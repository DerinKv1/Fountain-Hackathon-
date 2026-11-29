# -*- coding: utf-8 -*-
import zipfile, re, sys, json
from xml.etree import ElementTree as ET
p = r'C:\Users\kapla\.gemini\antigravity\scratch\voltshield\docs\voltshield-500-soru-cevap.xlsx'
ns = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
z = zipfile.ZipFile(p)
wb = ET.fromstring(z.read('xl/workbook.xml'))
sheets = wb.findall('.//m:sheet', ns)
print('sayfa:', [s.get('name') for s in sheets])
sh = ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
rows = []
for r in sh.findall('.//m:row', ns):
    cells = [''.join(t.text or '' for t in c.iter('{%s}t' % ns['m'])) for c in r.findall('m:c', ns)]
    rows.append(cells)
print('satir (baslik dahil):', len(rows), 'sutun:', {len(r) for r in rows})
print('baslik:', rows[0])
data = rows[1:]
print('bos hucre:', sum(1 for r in data for c in r if not c.strip()))
print('tekrar soru:', len(data) - len({r[0] for r in data}))
j = json.load(open(r'C:\Users\kapla\.gemini\antigravity\scratch\voltshield\src\data\assistantKnowledgeBase.json', encoding='utf-8'))
print('json:', len(j), 'excel ile ayni:', [(x['question'], x['answer']) for x in j] == [tuple(r) for r in data])
from collections import Counter
print(Counter(x['category'] for x in j))
def find(s): return [r for r in data if s in r[0]]
for q in ('Bursa Ağustos 2026 reaktif bedeli kaç TL?', 'Bursa Ağustos 2026 reaktif bedel faturanın yüzde kaçı?', 'Bursa Ağustos 2026 faturası Temmuz ayına göre neden arttı?'):
    print(find(q))
