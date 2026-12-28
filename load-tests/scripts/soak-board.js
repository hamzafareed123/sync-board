import http from "k6/http";
import { sleep, check } from "k6";
import { htmlReport } from "https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js";

export const options = {
  stages: [
    { duration: "2m", target: 50 },
    { duration: "20m", target: 50 },
    { duration: "1m", target: 0 },
  ],

  thresholds: {
    http_req_duration: ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const EMAIL = __ENV.EMAIL || "loadtest@test.com";
const PASSWORD = __ENV.PASSWORD || "Test@12345";

let token = null;
let tokenTime = 0;

function login() {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: EMAIL, password: PASSWORD }),
    { headers: { "Content-Type": "application/json" } },
  );
  token = res.json("data.accessToken");
  tokenTime = Date.now();
}

export default function () {
  if (!token || Date.now() - tokenTime > 15 * 60 * 1000) {
    login();
  }

  const res = http.get(`${BASE_URL}/api/room`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  check(res, {"status is 200": (r) => r.status === 200});

  if (res.status !== 200) {
    console.log(`Status is: ${res.status} Body: ${res.body}`);
  }
  sleep(1);
}

export function handleSummary(data){
    return {'results/soak-board.html':htmlReport(data)};
}

