"""從官方管道研究（2026-12-16，docs/research/）產生 App 用的精簡資料檔 prototype/data/channels.json。
用法：python3 scripts/build-channels.py .   （在專案根目錄執行）"""
import json, re, shutil, sys
ROOT = sys.argv[1]
full = json.load(open(ROOT + '/docs/research/official-channels-2026-12-16.json', encoding='utf8'))
summary = open(ROOT + '/docs/research/official-channels-summary-2026-12-16.md', encoding='utf8').read()

# 第三節的表格：縣市｜每案本人要做的事｜Email 認證｜人機驗證
sec = summary[summary.index('## 三、'):summary.index('## 四、')]
rows = {}
for line in sec.splitlines():
    m = re.match(r'^\| (\S+[市縣]) \| (.+?) \| (.+?) \| (.+?) \|$', line)
    if m and m.group(1) in full['counties']:
        rows[m.group(1)] = (m.group(2), m.group(3), m.group(4))
assert len(rows) == 22, len(rows)

WATERMARK_YES = {'基隆市', '雲林縣', '金門縣', '臺東縣', '南投縣'}
WATERMARK_NO = {'臺北市', '新北市', '高雄市', '宜蘭縣', '連江縣'}
readable = ' '.join(x for x in full['_meta']['reachability_2026_12_16']['可讀'] if '非檢舉系統' not in x)  # 只算真的讀到檢舉網站或其說明頁的
RESEARCH = 'docs/research/official-channels-2026-12-16.json'

out = {
    '_meta': {
        'description': '各縣市官方檢舉管道「每一件本人還要做的事」。依 2026-12-16 的唯讀研究整理；每個縣市的每一筆來源網址與可信度在 ' + RESEARCH + '。',
        'checked': '2026-12-16',
        'next_verify': '2027-03-16',
        'source': RESEARCH,
        'confidence_labels': full['_meta']['confidence_labels'],
        'note': '15 個縣市的檢舉網站從開發用的雲端主機連不上，這些縣市以第三方資料（iroowu，2026-09-26）為主；一律以官方網站實際畫面為準。',
        'always_by_owner': ['按送出（依法要實名，本系統不代送）', '驗證碼或人機驗證（依規定由本人做）', 'Email 認證連結（依規定由本人點）', '選照片上傳（技術限制：Safari 的書籤讀不到 Claude App 裡的照片）'],
    },
    'counties': {},
}
for county, (steps, email, challenge) in rows.items():
    c = full['counties'][county]
    simple = county.replace('市', '').replace('縣', '')
    conf = '官方頁面明載（部分）' if county in readable else '第三方資料'
    entry = {
        'steps': [s.strip() for s in re.split(r'→', re.sub(r'；或.*$', '', steps)) if s.strip()],
        'email_verify': email,
        'challenge': challenge,
        'watermark_required': True if county in WATERMARK_YES else False if county in WATERMARK_NO else None,
        'confidence': conf,
        'checked': '2026-12-16',
        'source': RESEARCH,
    }
    u = c.get('upload') or {}
    entry['upload'] = {'max_files': u.get('max_files'), 'max_total_mb': u.get('max_total_mb'), 'max_file_mb': u.get('max_file_mb'), 'confidence': u.get('confidence') or '推測／未確認'}
    tb = u.get('timestamp_burned_in_required') or {}
    # 官方頁面明文要求「畫面上要有時間」才產生壓印副本；其他（第三方資料或未寫明）預設「不要求、只提醒」（GAP-10、T41）
    official = tb.get('value') is True and tb.get('confidence') == '官方頁面明載'
    entry['burned_time'] = {'required': official, 'confidence': tb.get('confidence') or '推測／未確認', 'note': '官方明文要求畫面上看得到拍攝時間' if official else ('第三方資料說要壓時間，只提醒' if tb.get('value') is True else '不要求，只提醒')}
    alt = re.search(r'；或(.*)$', steps)
    apps = [a for a in c.get('apps', []) if (a.get('accepts_traffic_report') or {}).get('value') is True and '上架中' in str(a.get('status_2026_12_16', ''))]
    if apps:
        a = apps[0]
        stores = a.get('stores_reporter_data', {})
        v = stores.get('value')
        note = '可以把檢舉人資料存在 App 裡，之後自動帶入' if v is True else ('會記住檢舉人資料：' + re.sub(r'^會：', '', str(v))[:70]) if v not in (None, False) else ''
        entry['app'] = {'name': a['name'], 'note': note, 'store_url': a.get('store_url'), 'confidence': (a.get('accepts_traffic_report') or {}).get('confidence', '')}
    elif alt:
        entry['app_text'] = alt.group(1).strip()
    for o in c.get('other_channels', []):
        m = re.match(r'Email (\S+@\S+)', o.get('channel', ''))
        if m and o.get('detail', '').startswith('主要管道'):
            entry['email_channel'] = m.group(1)
    out['counties'][county] = entry

open(ROOT + '/prototype/data/channels.json', 'w', encoding='utf8').write(json.dumps(out, ensure_ascii=False, indent=2) + '\n')
print('counties', len(out['counties']))
for k in ['臺北市', '新北市', '金門縣', '基隆市']:
    print(k, json.dumps(out['counties'][k], ensure_ascii=False)[:400])
