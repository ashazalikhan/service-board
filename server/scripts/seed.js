require('dotenv').config();

const mongoose = require('mongoose');
const { Service, Incident } = require('../src/models');

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is required');
    process.exit(1);
  }

  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();

  const [payments, email, analytics] = await Service.create([
    { name: 'Payments API', description: 'Card processing and payouts' },
    { name: 'Email Delivery', description: 'Transactional email' },
    { name: 'Analytics', description: 'Usage metrics and dashboards' },
  ]);

  await Incident.create({
    title: 'Elevated error rate on charge endpoints',
    severity: 'high',
    status: 'investigating',
    service: payments._id,
    serviceName: payments.name,
    createdBy: 'seed',
  });

  await Incident.create({
    title: 'Brief SMTP delay',
    severity: 'low',
    status: 'resolved',
    service: email._id,
    serviceName: email.name,
    createdBy: 'seed',
    resolvedAt: new Date(),
  });

  console.log('Seed complete: 3 services, 1 open incident (Payments), 1 resolved (Email).');
  console.log('Board should show Payments red; Email and Analytics green.');
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});