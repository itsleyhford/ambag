// backend/tests/helpers/session.js
// Logs in once per email and reuses the cookie in the following requests.
import assert from "node:assert/strict";
import request from "supertest";

export function sessions(app) {
  const cookies = {};
  async function as(email) {
    if (!cookies[email]) {
      const res = await request(app).post("/api/auth/login").send({ email, password: "Ambag123!" });
      assert.equal(res.status, 200, `login as ${email}`);
      cookies[email] = res.headers["set-cookie"].find((c) => c.startsWith("ambag_token=")).split(";")[0];
    }
    return cookies[email];
  }
  async function call(email, method, path, body) {
    const req = request(app)[method](path).set("Cookie", await as(email));
    return body ? req.send(body) : req;
  }
  return { as, call };
}
