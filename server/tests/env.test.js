describe('env config', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
    jest.resetModules();
  });

  it('reads MONGO_URI, PORT and CLIENT_URL from the environment', () => {
    process.env.MONGO_URI = 'mongodb://db.example:27017/proofloop';
    process.env.PORT = '4000';
    process.env.CLIENT_URL = 'http://localhost:5173, https://app.example.com';

    const env = require('../src/config/env');

    expect(env.mongoUri).toBe('mongodb://db.example:27017/proofloop');
    expect(env.port).toBe(4000);
    expect(env.clientUrls).toEqual(['http://localhost:5173', 'https://app.example.com']);
  });
});
