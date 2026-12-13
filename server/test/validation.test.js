const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const app = require('../src/app');
const { Service, Incident } = require('../src/models');

let mongod;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

async function createService(name) {
  const res = await request(app)
    .post('/api/services')
    .send({ name })
    .expect(201);
  return res.body.service;
}

test('GET /api/incidents without service query returns 400', async () => {
  await request(app).get('/api/incidents').expect(400);
});

test('GET /api/incidents?service[$ne]=x returns 400 for non-string service query', async () => {
  await request(app).get('/api/incidents?service[$ne]=x').expect(400);
});

test('POST /api/incidents missing title returns 400', async () => {
  await request(app)
    .post('/api/incidents')
    .send({ severity: 'low', service: 'foo' })
    .expect(400);
});

test('POST /api/incidents missing severity returns 400', async () => {
  await request(app)
    .post('/api/incidents')
    .send({ title: 'Outage', service: 'foo' })
    .expect(400);
});

test('POST /api/incidents missing service returns 400', async () => {
  await request(app)
    .post('/api/incidents')
    .send({ title: 'Outage', severity: 'critical' })
    .expect(400);
});

test('POST /api/incidents with non-string service returns 400', async () => {
  await request(app)
    .post('/api/incidents')
    .send({ title: 'Outage', severity: 'critical', service: 123 })
    .expect(400);
});

test('POST /api/incidents with valid data returns 201 and creates incident', async () => {
  const service = await createService('Flaky API');
  const res = await request(app)
    .post('/api/incidents')
    .send({ title: 'Outage', severity: 'critical', service: service._id })
    .expect(201);
  assert.ok(res.body.incident._id);
  assert.strictEqual(res.body.incident.title, 'Outage');
  assert.strictEqual(res.body.incident.severity, 'critical');
  assert.strictEqual(res.body.incident.serviceName, 'Flaky API');
});

test('GET /api/incidents?service=<slug> returns incidents for the service', async () => {
  const service = await createService('Flaky API');
  await request(app)
    .post('/api/incidents')
    .send({ title: 'Outage', severity: 'critical', service: service._id })
    .expect(201);

  const res = await request(app)
    .get(`/api/incidents?service=${service.slug}`)
    .expect(200);
  assert.ok(res.body.incidents.length > 0, 'should find incidents for the service');
});

test('POST /api/incidents/:id/updates with missing note returns 400', async () => {
  const service = await createService('Flaky API');
  const res = await request(app)
    .post('/api/incidents')
    .send({ title: 'Outage', severity: 'critical', service: service._id })
    .expect(201);

  await request(app)
    .post(`/api/incidents/${res.body.incident._id}/updates`)
    .send({})
    .expect(400);
});

test('POST /api/incidents/:id/updates with whitespace-only note returns 400', async () => {
  const service = await createService('Flaky API');
  const res = await request(app)
    .post('/api/incidents')
    .send({ title: 'Outage', severity: 'critical', service: service._id })
    .expect(201);

  await request(app)
    .post(`/api/incidents/${res.body.incident._id}/updates`)
    .send({ note: '   ' })
    .expect(400);
});

test('POST /api/incidents/:id/updates with valid note returns 201', async () => {
  const service = await createService('Flaky API');
  const res = await request(app)
    .post('/api/incidents')
    .send({ title: 'Outage', severity: 'critical', service: service._id })
    .expect(201);

  const updateRes = await request(app)
    .post(`/api/incidents/${res.body.incident._id}/updates`)
    .send({ note: 'Fix applied' })
    .expect(201);
  assert.strictEqual(updateRes.body.update.note, 'Fix applied');
});

test('PATCH /api/incidents/:id with status resolved returns 400', async () => {
  const service = await createService('Flaky API');
  const res = await request(app)
    .post('/api/incidents')
    .send({ title: 'Outage', severity: 'critical', service: service._id })
    .expect(201);

  await request(app)
    .patch(`/api/incidents/${res.body.incident._id}`)
    .send({ status: 'resolved' })
    .expect(400);
});

test('GET /api/unknown returns 404', async () => {
  await request(app).get('/api/unknown').expect(404);
});
