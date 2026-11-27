import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from pathlib import Path
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree
from zoneinfo import ZoneInfo


BASE = 'https://www.fcbarcelona.com'
FIRST_TEAM = f'{BASE}/en/football/first-team'
ROME = ZoneInfo('Europe/Rome')
NOW = datetime.now(timezone.utc)
TODAY = NOW.astimezone(ROME).date()
SEASON = TODAY.year - (TODAY.month < 7)
DATA = Path(__file__).resolve().parents[1] / 'site' / 'data'
COMPETITIONS = {'liga': 'La Liga', 'copa': 'Copa del Rey', 'champions': 'Champions League'}
FIXTURE_CODES = {'la liga': 'liga', 'copa del rey': 'copa', 'copa del rey mapfre': 'copa',
                 'uefa champions league': 'champions'}
ESPN = 'https://site.api.espn.com/apis/site/v2/sports/soccer'
ESPN_LEAGUES = {'liga': 'esp.1', 'copa': 'esp.copa_del_rey', 'champions': 'uefa.champions'}
UEFA = 'https://www.uefa.com'
LIGA_TABLE = 'https://www.laliga.com/laliga-easports/clasificacion'
NEWS_FEED = 'https://news.google.com/rss/search?' + urlencode({
    'q': '("FC Barcelona" OR "Barça" OR "Barcellona") (calcio OR Liga OR Champions OR Flick) -femminile -basket -Femení when:7d',
    'hl': 'it', 'gl': 'IT', 'ceid': 'IT:it',
})
ITALIAN_PUBLISHERS = {'calcio.com', 'corrieredellosport.it', 'dazn.com', 'eurosport.it', 'gazzetta.it',
                      'goal.com', 'it.uefa.com', 'sport.sky.it', 'sportmediaset.mediaset.it',
                      'tuttomercatoweb.com', 'tuttosport.com'}


def download(url, limit=5_000_000):
    request = Request(url, headers={'User-Agent': 'BarcaWatch/1.0 (+https://github.com/VictorColom/barca-watch)'})
    with urlopen(request, timeout=25) as response:
        content = response.read(limit + 1)
        if len(content) > limit:
            raise ValueError('Risposta della fonte troppo grande')
        return content.decode('utf-8')


def clean(markup):
    return ' '.join(unescape(re.sub(r'<[^>]*>', '', markup)).split())


def capture(pattern, markup):
    match = re.search(pattern, markup, re.S)
    return match.group(1) if match else ''


def field(class_name, markup):
    return clean(capture(r'<(?:span|div)\s+class="(?:[^"<>]*\s)?' + re.escape(class_name)
                         + r'(?=[\s"])[^"]*"[^>]*>(.*?)</(?:span|div)>', markup))


def utc(milliseconds):
    return datetime.fromtimestamp(int(milliseconds) / 1000, timezone.utc)


def fixtures(html, completed=False):
    items = {}
    for block in re.findall(r'<li class="fixture-result-list__fixture"[^>]*>(.*?)</li>', html, re.S):
        path = capture(r'<a href="(/en/matches/\d+/[^"<>]+)"', block)
        competition = FIXTURE_CODES.get(field('fixture-result-list__name', block).lower())
        if not (competition and path.endswith(f'-{SEASON}-{SEASON + 1}')):
            continue
        match_id = path.split('/')[3]
        if match_id in items:
            continue
        kickoff = capture(r'data-kickoff="(\d+)"', block)
        day_value = capture(r'data-fixture-date="(\d+)"', block)
        home = field('fixture-info__name--home', block)
        away = field('fixture-info__name--away', block)
        if not day_value or not home or not away or 'FC Barcelona' not in (home, away):
            raise ValueError(f'Dati partita incompleti: {match_id}')
        badges = re.findall(r'src="//resources\.fcbarcelona\.pulselive\.com/badges/club/40/([\w-]+)\.png;?"', block)
        date = utc(day_value).astimezone(ROME).date()
        item = {'id': match_id, 'competition': competition, 'date': date.isoformat(),
                'kickoff': utc(kickoff or day_value).isoformat() if kickoff or completed else None,
                'round': field('fixture-result-list__stage', block),
                'venue': field('fixture-result-list__stage-location', block),
                'home': home, 'away': away, 'badges': badges[:2] if len(badges) >= 2 else [],
                'url': urljoin(BASE, path)}
        if completed:
            score = re.fullmatch(r'(\d+)\s*[-–:]\s*(\d+)', field('fixture-info__score', block))
            if not score:
                continue
            item['score'] = [int(value) for value in score.groups()]
        elif date < TODAY:
            continue
        items.setdefault(match_id, item)
    return sorted(items.values(), key=lambda item: (item['date'], item['kickoff'] or ''), reverse=completed)


def liga(html):
    page = json.loads(capture(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html))['props']['pageProps']
    if int(page['season']) != SEASON or page['competition'] != 'primera-division':
        raise ValueError('Classifica Liga di un’altra competizione o stagione')
    keys = {'position': 'position', 'points': 'points', 'played': 'played', 'wins': 'won', 'draws': 'drawn',
            'losses': 'lost', 'gf': 'goals_for', 'ga': 'goals_against', 'gd': 'goal_difference'}
    zones = {'Champions League': 'champions', 'Europa League': 'europa',
             'Conference League': 'conference', 'Descenso': 'relegation'}
    rows = []
    for row in page['standings']:
        team = row['team']
        zone = (row.get('qualify') or {}).get('name')
        rows.append({'team': team['nickname'] or team['name'], 'barca': team['slug'] == 'fc-barcelona',
                     'zone': zones.get(zone), **{key: int(row[name]) for key, name in keys.items()}})
    return verify_standings(rows, 20)


def champions(text):
    data = json.loads(text)
    if data.get('season', {}).get('year') != SEASON:
        raise ValueError('Classifica Champions di un’altra stagione')
    keys = {'position': 'rank', 'points': 'points', 'played': 'gamesPlayed',
            'wins': 'wins', 'draws': 'ties', 'losses': 'losses',
            'gf': 'pointsFor', 'ga': 'pointsAgainst', 'gd': 'pointDifferential'}
    for group in data['children']:
        entries = group['standings']['entries']
        if len(entries) != 36:
            continue
        rows = []
        for entry in entries:
            team = entry['team']
            is_barca = team['id'] == '83'
            stats = {stat['name']: stat.get('value') for stat in entry['stats']}
            rows.append({'team': 'FC Barcelona' if is_barca else team['displayName'], 'barca': is_barca,
                         **{key: int(stats[name]) for key, name in keys.items()}})
        return verify_standings(rows, 36)
    raise ValueError('Fase campionato Champions assente dalla fonte')


def verify_standings(rows, expected):
    if len(rows) != expected or sum(row['barca'] for row in rows) != 1:
        raise ValueError('Classifica incompleta nella fonte')
    if {row['position'] for row in rows} != set(range(1, expected + 1)):
        raise ValueError('Posizioni della classifica non valide')
    return sorted(rows, key=lambda row: row['position'])


def italian_news(xml):
    try:
        channel = ElementTree.fromstring(xml).find('channel')
    except ElementTree.ParseError as error:
        raise ValueError('Feed delle notizie non valido') from error
    if channel is None or channel.findtext('language') != 'it':
        raise ValueError('Feed italiano assente dalla fonte')
    items = []
    seen_titles = set()
    for article in channel.findall('item'):
        source = article.find('source')
        if source is None or not source.text:
            continue
        domain = (urlsplit(source.get('url', '')).hostname or '').removeprefix('www.')
        if domain not in ITALIAN_PUBLISHERS:
            continue
        title = article.findtext('title', '').removesuffix(f' - {source.text}').strip()
        lower_title = title.casefold()
        if not re.search(r'\b(barcellona|barça|fc barcelona|blaugrana)\b', lower_title) or lower_title in seen_titles:
            continue
        if re.search(r'femminil|femení|basket|futsal|eurolega|pronostic|scommess|\bquote\b', lower_title):
            continue
        link = article.findtext('link', '')
        url = urlsplit(link)
        if url.scheme != 'https' or url.hostname != 'news.google.com' or not url.path.startswith('/rss/articles/'):
            continue
        try:
            instant = parsedate_to_datetime(article.findtext('pubDate', '')).astimezone(timezone.utc)
        except (ValueError, TypeError):
            continue
        if NOW - timedelta(days=8) <= instant <= NOW + timedelta(minutes=30):
            seen_titles.add(lower_title)
            items.append({'date': instant.astimezone(ROME).date().isoformat(), 'publishedAt': instant.isoformat(),
                          'title': title, 'url': link, 'publisher': source.text})
    return sorted(items, key=lambda item: item['publishedAt'], reverse=True)[:12]


def espn_matches(text, competition):
    data = json.loads(text)
    if data.get('team', {}).get('id') != '83' or data.get('requestedSeason', data['season'])['year'] != SEASON:
        raise ValueError('Calendario ESPN di un’altra squadra o stagione')
    matches = []
    for event in data['events']:
        match = event['competitions'][0]
        status = match['status']['type']
        if not status['completed'] or not status['name'].startswith(('STATUS_FULL_TIME', 'STATUS_FINAL')):
            continue
        sides = {team['homeAway']: team for team in match['competitors']}
        home, away = (sides[side]['team'] for side in ('home', 'away'))
        if '83' not in (home['id'], away['id']):
            continue
        date = datetime.fromisoformat(match['date'].replace('Z', '+00:00')).astimezone(ROME).date()
        score = [int(sides[side]['score']['value']) for side in ('home', 'away')]
        matches.append({'id': event['id'], 'date': date.isoformat(), 'competition': competition,
                        'home': 'FC Barcelona' if home['id'] == '83' else home['shortDisplayName'],
                        'away': 'FC Barcelona' if away['id'] == '83' else away['shortDisplayName'], 'score': score,
                        'url': f"https://www.espn.com/soccer/match/_/gameId/{event['id']}"})
    return matches


def uefa_matches(html):
    paths = {path.split('/')[3].split('--')[0]: path for path in
             re.findall(r'href="(/uefachampionsleague/match/\d+--[^"/]+/)"', html)}
    games = {}
    for options in re.findall(r'data-plugin="pk-match-unit"\s+data-options="([^"]+)"', html):
        match = json.loads(unescape(options))['match']
        if match['status'] == 'Finished' and match['id'] in paths:
            day = datetime.fromisoformat(match['kickOffTime']['dateTime']).astimezone(ROME).date().isoformat()
            games[day] = f"{UEFA}{paths[match['id']]}statistics/"
    return games


def uefa_distance(html, match):
    options = capture(r'data-plugin="live-stats"\s+data-options="([^"]+)"', html)
    teams = json.loads(unescape(options))['matchEntity']
    home = match['home'] == 'FC Barcelona'
    side = 'homeTeam' if home else 'awayTeam'
    if teams[side]['id'] != '50080':
        raise ValueError('Tabellino UEFA di un’altra squadra')
    field = 'data' if home else 'second-data'
    tag = capture(r'(<pk-list-stat-item\b[^>]+data-stat-type="distance_covered"[^>]*>)', html)
    value = capture(r'\s' + field + r'="([\d.]+)"', tag)
    return float(value) if value and float(value) > 0 else None


def uefa_player_tracking(url, match):
    match_id = capture(r'/match/(\d+)--', url)
    if not match_id:
        raise ValueError('Identificativo partita UEFA assente')
    lineup = json.loads(download(f'https://match.uefa.com/v5/matches/{match_id}/lineups'))
    side = 'homeTeam' if match['home'] == 'FC Barcelona' else 'awayTeam'
    team = lineup[side]
    if lineup['matchId'] != match_id or team['team']['id'] != '50080':
        raise ValueError('Formazione UEFA di un’altra partita o squadra')

    shirts = {member['player']['id']: str(member['jerseyNumber']) for member in [*team['field'], *team['bench']]
              if member.get('jerseyNumber') is not None}
    raw = download(f'https://matchstats.uefa.com/v1/player-statistics/{match_id}', limit=10_000_000)
    tracked = {}
    for player in json.loads(raw):
        shirt = shirts.get(player.get('playerId'))
        if player.get('teamId') != '50080' or shirt is None:
            continue
        stats = {stat['name']: stat.get('value', '') for stat in player['statistics']
                 if stat['name'] in ('minutes_played_official', 'distance_covered')}
        reported_minutes = stats.get('minutes_played_official', '')
        reported_distance = stats.get('distance_covered', '')
        values = {}
        if re.fullmatch(r'\d+', reported_minutes) and int(reported_minutes) <= 120:
            values['minutes'] = int(reported_minutes)
        if re.fullmatch(r'\d+(?:\.\d+)?', reported_distance) and float(reported_distance) > 0:
            values['distanceKm'] = float(reported_distance)
        if values:
            tracked[shirt] = values
    if not tracked:
        raise ValueError('Statistiche individuali UEFA non ancora pubblicate')
    return tracked


def espn_minutes(data, roster):
    events = [event for event in data.get('keyEvents', []) if not event.get('shootout')]
    if not any(event['type']['type'] == 'end-regular-time' for event in events):
        return None, {}
    duration = 120 if any(event.get('period', {}).get('number') in (3, 4) for event in events) else 90
    entries = {player['athlete']['id']: 0 for player in roster if player.get('starter')}
    exits = {}
    for event in events:
        if event.get('team', {}).get('id') != '83':
            continue
        kind = event['type']['type']
        if kind != 'substitution' and not ('red-card' in kind or 'second-yellow' in kind):
            continue
        participants = [person.get('athlete', {}).get('id') for person in event.get('participants', [])]
        clock = event.get('clock', {})
        minute = re.match(r'^(\d+)', clock.get('displayValue', ''))
        if not minute or not all(participants):
            continue
        time = min(int(minute.group(1)), duration)
        if kind == 'substitution' and len(participants) == 2:
            entered, departed = participants
            entries[entered] = time
            exits.setdefault(departed, time)
        elif kind != 'substitution' and participants:
            exits.setdefault(participants[0], time)

    minutes = {}
    for player in roster:
        athlete = player['athlete']['id']
        if athlete not in entries or (player.get('subbedOut') and athlete not in exits):
            continue
        end = exits.get(athlete, duration)
        if end >= entries[athlete]:
            minutes[athlete] = end - entries[athlete]
    return duration, minutes


def espn_details(text, match):
    data = json.loads(text)
    if data['header']['id'] != match['id']:
        raise ValueError('Tabellino ESPN di un’altra partita')
    metrics = {'possessionPct': 'possessionPct', 'totalShots': 'shots', 'shotsOnTarget': 'shotsOnTarget',
               'wonCorners': 'corners', 'foulsCommitted': 'fouls', 'yellowCards': 'yellowCards',
               'redCards': 'redCards', 'accuratePasses': 'accuratePasses', 'offsides': 'offsides'}
    info = next((team for team in data['boxscore']['teams'] if team['team']['id'] == '83'), None)
    detail = {'metrics': {metrics[stat['name']]: float(stat['displayValue']) for stat in (info or {}).get('statistics', [])
                          if stat['name'] in metrics and re.fullmatch(r'\d+(?:\.\d+)?', stat['displayValue'])}}
    roster = next((team['roster'] for team in data.get('rosters', []) if team['team']['id'] == '83'), [])
    duration, minutes = espn_minutes(data, roster)
    if duration is not None:
        detail['matchMinutes'] = duration
    players = []
    scored = {}
    for player in roster:
        stats = {stat['name']: int(stat['value']) for stat in player.get('stats', []) if stat.get('value') is not None}
        name = player['athlete']['displayName']
        if stats.get('appearances'):
            players.append({'player': name, 'goals': stats.get('totalGoals', 0),
                            'assists': stats.get('goalAssists', 0), 'shots': stats.get('totalShots', 0),
                            'minutes': minutes.get(player['athlete']['id']), 'shirt': player.get('jersey')})
            if stats.get('totalGoals'):
                scored[player['athlete']['id']] = (name, stats['totalGoals'])
    goals = []
    for event in data.get('keyEvents', []):
        if not event.get('scoringPlay') or event.get('shootout') or event.get('team', {}).get('id') != '83':
            continue
        own_goal = 'own goal' in event.get('type', {}).get('text', '').lower()
        athlete = next(iter(event.get('participants', [])), {}).get('athlete', {})
        if athlete.get('displayName'):
            goals.append({'player': athlete['displayName'], 'ownGoal': own_goal,
                          'minute': event.get('clock', {}).get('displayValue', '')})
    if players:
        detail['players'] = sorted(players, key=lambda player: (-player['goals'], -player['assists'], -player['shots'], player['player']))
    expected = match['score'][0 if match['home'] == 'FC Barcelona' else 1]
    if len(goals) == expected:
        detail['goals'] = goals
    elif scored and sum(count for _, count in scored.values()) == expected:
        detail['goals'] = [{'player': name, 'ownGoal': False} for name, count in scored.values() for _ in range(count)]
    return detail


def enrich_match(match, tracking_url, previous):
    detail = {**previous, **match}
    recent = match['date'] >= (TODAY - timedelta(days=3)).isoformat()
    missing_shirts = tracking_url and any('shirt' not in player for player in detail.get('players', []))
    if 'goals' not in detail or not detail.get('metrics') or 'matchMinutes' not in detail or missing_shirts or recent:
        try:
            url = f"{ESPN}/{ESPN_LEAGUES[match['competition']]}/summary?event={match['id']}"
            stats = espn_details(download(url), match)
            stats['metrics'] = {**detail.get('metrics', {}), **stats['metrics']}
            detail.update(stats)
        except (OSError, TypeError, ValueError, KeyError) as error:
            print(f"::warning::ESPN {match['id']}: {error}", file=sys.stderr)
    if tracking_url and ('distanceKm' not in detail.get('metrics', {}) or recent):
        try:
            distance = uefa_distance(download(tracking_url), match)
            if distance is not None:
                detail.setdefault('metrics', {})['distanceKm'] = distance
                detail['trackingUrl'] = tracking_url
        except (OSError, TypeError, ValueError, KeyError) as error:
            print(f"::warning::UEFA {match['id']}: {error}", file=sys.stderr)
    if tracking_url and ('playerTracking' not in detail or recent):
        try:
            detail['playerTracking'] = uefa_player_tracking(tracking_url, match)
            detail['trackingUrl'] = tracking_url
        except (OSError, TypeError, ValueError, KeyError) as error:
            print(f"::warning::Giocatori UEFA {match['id']}: {error}", file=sys.stderr)
    return detail


def refresh_stats(executor, previous):
    old = {match['id']: match for match in previous.get('items', [])}
    requests = {executor.submit(download, f'{ESPN}/{league}/teams/83/schedule?season={SEASON}'): key
                for key, league in ESPN_LEAGUES.items()}
    tracking = executor.submit(download, f'{UEFA}/uefachampionsleague/clubs/50080--barcelona/matches/')
    matches = dict(old)
    working = False
    for response in as_completed(requests):
        competition = requests[response]
        try:
            matches.update((match['id'], match) for match in espn_matches(response.result(), competition))
            working = True
        except (OSError, TypeError, ValueError, KeyError) as error:
            print(f'::warning::Calendario ESPN {competition}: {error}', file=sys.stderr)
    try:
        uefa = uefa_matches(tracking.result())
    except (OSError, TypeError, ValueError, KeyError) as error:
        print(f'::warning::Calendario UEFA: {error}', file=sys.stderr)
        uefa = {}
    if not working:
        return None
    pending = [executor.submit(enrich_match, match, uefa.get(match['date']) if match['competition'] == 'champions' else None,
                               old.get(match['id'], {})) for match in matches.values()]
    return sorted((job.result() for job in as_completed(pending)), key=lambda match: match['date'], reverse=True)


def ics_text(value):
    return (value.replace('\\', '\\\\').replace(';', '\\;').replace(',', '\\,')
            .replace('\r\n', '\\n').replace('\r', '\\n').replace('\n', '\\n'))


def fold(line):
    result = ['']
    byte_count = 0
    for character in line:
        size = len(character.encode('utf-8'))
        if byte_count + size > 75:
            result.append(' ')
            byte_count = 1
        result[-1] += character
        byte_count += size
    return '\r\n'.join(result)


def calendar(data):
    stamp = NOW.strftime('%Y%m%dT%H%M%SZ')
    lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Barca Watch//Calendario FC Barcelona//IT',
             'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Barça Watch · FC Barcelona']
    matches = {match['id']: match for key in ('schedule', 'results')
               for match in data.get(key, {}).get('items', [])}
    for match in sorted(matches.values(), key=lambda item: item['date']):
        if not match['kickoff']:
            continue
        start = datetime.fromisoformat(match['kickoff'])
        end = start + timedelta(hours=2)
        lines.extend(['BEGIN:VEVENT', f"UID:barca-{match['id']}@barca-watch", f'DTSTAMP:{stamp}',
                      f'DTSTART:{start:%Y%m%dT%H%M%SZ}', f'DTEND:{end:%Y%m%dT%H%M%SZ}',
                      'SUMMARY:' + ics_text(f"{match['home']} – {match['away']}"),
                      'LOCATION:' + ics_text(match['venue']), 'URL:' + match['url'],
                      'DESCRIPTION:' + ics_text(COMPETITIONS[match['competition']]), 'END:VEVENT'])
    return '\r\n'.join(map(fold, [*lines, 'END:VCALENDAR'])) + '\r\n'


def store(path, content):
    pending = path.with_suffix('.tmp')
    pending.write_bytes(content.encode('utf-8'))
    pending.replace(path)


def main():
    path = DATA / 'snapshot.json'
    previous = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    data = previous if previous.get('season') == SEASON else {'season': SEASON}
    sources = {'schedule': (f'{FIRST_TEAM}/schedule', fixtures),
               'results': (f'{FIRST_TEAM}/results', lambda text: fixtures(text, completed=True)),
               'liga': (LIGA_TABLE, liga),
               'champions': (f'https://site.api.espn.com/apis/v2/sports/soccer/uefa.champions/standings?season={SEASON}', champions),
               'news': (NEWS_FEED, italian_news)}
    fresh = []
    with ThreadPoolExecutor(max_workers=3) as executor:
        requests = {executor.submit(download, url): name for name, (url, _) in sources.items()}
        for request in as_completed(requests):
            name = requests[request]
            try:
                items = sources[name][1](request.result())
                if name in ('schedule', 'results') and not items and data.get(name, {}).get('items'):
                    if name == 'results' or any(match['date'] >= TODAY.isoformat() for match in data[name]['items']):
                        raise ValueError('La fonte ha restituito una lista inattesa vuota')
                data[name] = {'updatedAt': NOW.isoformat(), 'items': items}
                fresh.append(name)
                print(f'{name}: {len(items)}')
            except (OSError, ValueError, KeyError, TypeError) as error:
                print(f'::warning::{name}: {error}', file=sys.stderr)
        stats = refresh_stats(executor, data.get('stats', {}))
        if stats is not None:
            data['stats'] = {'updatedAt': NOW.isoformat(), 'items': stats}
            fresh.append('stats')
            print(f"stats: {len(stats)}, con distanza UEFA: {sum('distanceKm' in match.get('metrics', {}) for match in stats)}")
    if not fresh:
        raise SystemExit('Nessuna fonte aggiornata. Conservato lo snapshot precedente.')
    DATA.mkdir(parents=True, exist_ok=True)
    store(path, json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + '\n')
    store(DATA / 'barca.ics', calendar(data))


if __name__ == '__main__':
    main()
