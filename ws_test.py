import asyncio
import websockets
import json

async def test():
    async with websockets.connect('ws://localhost:8000/api/ws/wells/15%2F9-F-15') as ws:
        for _ in range(5):
            msg = await ws.recv()
            data = json.loads(msg)
            if data['type'] == 'ml_update':
                print(data['data'])
                break

asyncio.run(test())
