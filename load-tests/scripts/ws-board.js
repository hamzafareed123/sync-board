import http from 'k6/http';
import ws from 'k6/ws';
import { check } from 'k6';
import { Trend, Counter } from 'k6/metrics';
import { htmlReport } from "https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js";

const msgDelay = new Trend('ws_msg_delay', true);
const joinTime = new Trend('ws_join_time', true);
const wsErrors = new Counter('ws_errors');

export const options = {
  stages: [
    { duration: '30s', target: 15 },
    { duration: '1m',  target: 40 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    ws_msg_delay: ['p(95)<300'],
    ws_join_time: ['p(95)<500'],
    ws_errors: ['count<1'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const WS_URL = BASE_URL.replace('http', 'ws');
const EMAIL = __ENV.EMAIL || 'loadtest@test.com';
const PASSWORD = __ENV.PASSWORD || 'Test@12345';
const ROOM_ID = __ENV.ROOM_ID;

export function setup() {
  if (!ROOM_ID) throw new Error('Pass -e ROOM_ID=6b349ba00e3df1717fe8c01b');
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: EMAIL, password: PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  return { token: res.json('data.accessToken') };
}

export default function (data) {
  const url = `${WS_URL}/socket.io/?EIO=4&transport=websocket`;

  const res = ws.connect(url, {}, function (socket) {
    let joinStart = 0;

    socket.on('message', (msg) => {
      if (msg.startsWith('0')) {               // engine.io open
        socket.send(`40${JSON.stringify({ token: data.token })}`);
      } else if (msg === '2') {                // server ping
        socket.send('3');
      } else if (msg.startsWith('40')) {       // connected to socket.io
        joinStart = Date.now();
        socket.send(`42${JSON.stringify(['room:join', ROOM_ID])}`);
      } else if (msg.startsWith('44')) {       // connection refused
        wsErrors.add(1);
        console.log(`connect error: ${msg}`);
        socket.close();
      } else if (msg.startsWith('42')) {       // event
        const [event, payload] = JSON.parse(msg.slice(2));
        if (event === 'room:joined') {
          joinTime.add(Date.now() - joinStart);
          socket.setInterval(() => {           // send a preview every 500 ms
            socket.send(`42${JSON.stringify(['element:preview', { roomId: ROOM_ID, sentAt: Date.now() }])}`);
          }, 500);
        } else if (event === 'element:preview' && payload && payload.sentAt) {
          msgDelay.add(Date.now() - payload.sentAt);
        } else if (event === 'error') {
          wsErrors.add(1);
          console.log(`server error: ${msg}`);
        }
      }
    });

    socket.on('error', (e) => {
      wsErrors.add(1);
      console.log(`socket error: ${e.error()}`);
    });

    socket.setTimeout(() => socket.close(), 30000); // stay 30 s, then reconnect
  });

  check(res, { 'ws status is 101': (r) => r && r.status === 101 });
}

export function handleSummary(data) {
  return { 'results/ws-board.html': htmlReport(data) };
}