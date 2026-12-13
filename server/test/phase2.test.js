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

async function boardColorForSlug(slug) {
  const res = await request(app).get('/api/board').expect(200);
  const row = res.body.services.find((s) => s.slug === slug);
  assert.ok(row, `service ${slug} on board`);
  return row.color;
}

test('T1: a service with no incidents is green', async () => {
  const created = await request(app)
    .post('/api/services')
    .send({ name: 'Idle Service', description: 'noop' })
    .expect(201);

  const color = await boardColorForSlug(created.body.service.slug);
  assert.equal(color, 'green');
});

test('T2: a service with one open incident is red', async () => {
  const created = await request(app)
    .post('/api/services')
    .send({ name: 'Flaky API' })
    .expect(201);

  await request(app)
    .post('/api/incidents')
    .send({
      title: 'Outage',
      severity: 'critical',
      service: created.body.service._id,
    })
    .expect(201);

  const color = await boardColorForSlug(created.body.service.slug);
  assert.equal(color, 'red');
});

test('T3: resolving the only incident turns it green and sets resolvedAt', async () => {
  const created = await request(app)
    .post('/api/services')
    .send({ name: 'Recoverable' })
    .expect(201);

  const incidentRes = await request(app)
    .post('/api/incidents')
    .send({
      title: 'Degraded',
      severity: 'medium',
      service: created.body.service._id,
    })
    .expect(201);

  assert.equal(await boardColorForSlug(created.body.service.slug), 'red');

  const resolved = await request(app)
    .post(`/api/incidents/${incidentRes.body.incident._id}/resolve`)
    .expect(200);

  assert.equal(resolved.body.incident.status, 'resolved');
  assert.ok(resolved.body.incident.resolvedAt);

  const color = await boardColorForSlug(created.body.service.slug);
  assert.equal(color, 'green');
});

test('T4: a service with an open incident older than the 10 most recent is still red', async () => {
  const target = await Service.create({
    name: 'Legacy Sink',
    slug: 'legacy-sink',
    description: '',
  });

  const filler = await Service.create({
    name: 'Noise Generator',
    slug: 'noise-generator',
    description: '',
  });

  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  await Incident.create({
    title: 'Ancient open incident',
    severity: 'high',
    status: 'monitoring',
    service: target._id,
    serviceName: target.name,
    createdBy: 'test',
    createdAt: monthAgo,
    updatedAt: monthAgo,
  });

  const now = new Date();
  for (let i = 0; i < 12; i += 1) {
    await Incident.create({
      title: `Recent filler ${i}`,
      severity: 'low',
      status: 'resolved',
      service: filler._id,
      serviceName: filler.name,
      createdBy: 'test',
      resolvedAt: now,
      createdAt: new Date(now.getTime() - i * 60_000),
      updatedAt: new Date(now.getTime() - i * 60_000),
    });
  }

  const board = await request(app).get('/api/board').expect(200);
  assert.equal(board.body.incidents.length, 10);

  const targetRow = board.body.services.find((s) => s.slug === 'legacy-sink');
  assert.equal(targetRow.color, 'red');
});

test('T5: PATCH to status resolved is rejected with 400', async () => {
  const created = await request(app)
    .post('/api/services')
    .send({ name: 'Patch Guard' })
    .expect(201);

  const incidentRes = await request(app)
    .post('/api/incidents')
    .send({
      title: 'Cannot resolve via patch',
      severity: 'low',
      service: created.body.service._id,
    })
    .expect(201);

  await request(app)
    .patch(`/api/incidents/${incidentRes.body.incident._id}`)
    .send({ status: 'resolved' })
    .expect(400);
});