import urllib.request, urllib.error, json, time, uuid, os

base = 'http://127.0.0.1:8000'

def req(method, url, data=None, headers=None):
    r = urllib.request.Request(base + url, data=data, method=method)
    if headers:
        for k, v in headers.items():
            r.add_header(k, v)
    with urllib.request.urlopen(r, timeout=900) as resp:
        return resp.status, resp.read()

def upload(path, name):
    b = '----b' + uuid.uuid4().hex
    with open(path, 'rb') as f:
        fd = f.read()
    body = (('--' + b + '\r\nContent-Disposition: form-data; name="file"; filename="%s"\r\n'
             'Content-Type: video/mp4\r\n\r\n') % name).encode() + fd + ('\r\n--' + b + '--\r\n').encode()
    st, data = req('POST', '/api/videos', body, {'Content-Type': 'multipart/form-data; boundary=' + b})
    return json.loads(data)

def mp(content, strategy, vid):
    b = '----b' + uuid.uuid4().hex
    parts = []
    for k, val in [('content', content), ('strategy', strategy)]:
        parts.append(('--' + b + '\r\nContent-Disposition: form-data; name="%s"\r\n\r\n%s\r\n' % (k, val)).encode())
    parts.append(('--' + b + '--\r\n').encode())
    body = b''.join(parts)
    return req('POST', '/api/videos/%s/import' % vid, body, {'Content-Type': 'multipart/form-data; boundary=' + b})

def wait_ready(vid):
    for _ in range(240):
        vx = json.loads(req('GET', '/api/videos/%s' % vid)[1])
        if vx['status'] in ('ready', 'error'):
            return vx
        time.sleep(2)
    return json.loads(req('GET', '/api/videos/%s' % vid)[1])

print('1. upload speech video')
v = upload(r'C:\Users\Avinash\AppData\Local\Temp\opencode\speech.mp4', 'speech.mp4')
vid = v['id']
print('   id', vid)

print('2. auto-transcribe')
req('POST', '/api/videos/%s/transcribe' % vid)
vx = wait_ready(vid)
assert vx['status'] == 'ready', vx
cues = json.loads(req('GET', '/api/videos/%s/captions' % vid)[1])['cues']
print('   transcribed cues:', len(cues), 'lang', vx['language'])
assert len(cues) > 0
assert abs(cues[0]['start'] - 0.0) < 0.5

print('3. import captions with WRONG timings + UPPERCASE, strategy=align')
import re
def ts(s):
    ms = int(round(s * 1000)); h, rem = divmod(ms, 3600000); m, rem = divmod(rem, 60000); s2, mm = divmod(rem, 1000)
    return '%02d:%02d:%02d,%03d' % (h, m, s2, mm)
lines = []
for i, c in enumerate(cues, 1):
    lines.append('%d\n%s --> %s\n%s\n' % (i, ts(c['start'] + 5.0), ts(c['end'] + 5.0), c['text'].upper()))
bad = '\n'.join(lines)
mp(bad, 'align', vid)
vx = wait_ready(vid)
assert vx['status'] == 'ready', vx
alc = json.loads(req('GET', '/api/videos/%s/captions' % vid)[1])['cues']
print('   realigned', len(alc), 'cues')
ok = all(abs(a['start'] - b['start']) < 0.5 for a, b in zip(alc, cues))
print('   re-aligned to correct times:', ok)
assert ok

print('4. export SRT / VTT')
st, srt = req('GET', '/api/videos/%s/captions/export?fmt=srt' % vid)
st2, vtt = req('GET', '/api/videos/%s/captions/export?fmt=vtt' % vid)
print('   srt', st, len(srt), 'vtt', st2, len(vtt))
assert st == 200 and st2 == 200

print('5. edit captions (PUT)')
data = json.dumps([{'start': 0.0, 'end': 1.0, 'text': 'Edited'}]).encode()
st, _ = req('PUT', '/api/videos/%s/captions' % vid, data, {'Content-Type': 'application/json'})
assert st == 200
print('   put ok')

print('6. burn-in + poll burn-status')
req('POST', '/api/videos/%s/burn' % vid)
ready = False
for _ in range(240):
    st, b = req('GET', '/api/videos/%s/burn-status' % vid)
    if json.loads(b)['ready']:
        ready = True
        break
    time.sleep(2)
print('   burned ready:', ready)
assert ready

print('7. fetch burned video')
st, data = req('GET', '/api/videos/%s/burned' % vid)
print('   burned bytes:', len(data))
assert st == 200 and len(data) > 10000

print('\nALL END-TO-END CHECKS PASSED')
