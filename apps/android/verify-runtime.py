"""Read-only native bridge/health smoke test against an owned emulator WebView.

Requires websocket-client and adb forward tcp:9223 to that app's devtools socket.
Does not log credentials, payment details or chart data.
"""
import json
import urllib.request
import websocket
import time

targets = json.load(urllib.request.urlopen('http://127.0.0.1:9223/json'))
page = next(item for item in targets if item['url'].startswith('https://appassets.androidplatform.net/assets/web/'))
connection = websocket.create_connection(page['webSocketDebuggerUrl'], timeout=15)
expression = r'''window.__nativeSmoke=null;(async()=>{
  const call=(type,payload={})=>new Promise((resolve,reject)=>{
    const id='native-smoke-'+Date.now();
    const timer=setTimeout(()=>reject(Error('bridge timeout')),5000);
    HorosaNative.onmessage=e=>{const result=JSON.parse(e.data);if(result.id===id){clearTimeout(timer);resolve(result)}};
    HorosaNative.postMessage(JSON.stringify({id,type,payload}));
  });
  const platform=await call('getPlatform');
  const rejected=await call('deleteEverything');
  const unsafeLink=await call('openExternal',{url:'javascript:alert(1)'});
  return {origin:location.origin,rendered:document.body.innerText.includes('出生信息'),
    platform,unknownOperationRejected:!rejected.ok,unsafeLinkRejected:!unsafeLink.ok,
    secureRandomUuid:typeof crypto.randomUUID==='function'};
})().then(result=>window.__nativeSmoke=result).catch(e=>window.__nativeSmoke={error:e.message});'started' '''
connection.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {
    'expression': expression, 'returnByValue': True}}))
while True:
    result = json.loads(connection.recv())
    if result.get('id') == 1:
        if 'exceptionDetails' in result.get('result', {}):
            raise RuntimeError(result['result']['exceptionDetails'])
        break
for attempt in range(12):
    time.sleep(1)
    request_id = attempt + 2
    connection.send(json.dumps({'id': request_id, 'method': 'Runtime.evaluate', 'params': {
        'expression': 'window.__nativeSmoke', 'returnByValue': True}}))
    while True:
        result = json.loads(connection.recv())
        if result.get('id') == request_id:
            data = result['result']['result'].get('value')
            break
    if data:
        assert data.get('rendered') and data.get('platform', {}).get('ok'), data
        assert data['unknownOperationRejected'] and data['unsafeLinkRejected']
        print(json.dumps(data, ensure_ascii=False, indent=2))
        break
else:
    raise RuntimeError('No bridge result within 12 seconds')
connection.close()
