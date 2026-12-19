const mongoose = require('mongoose');
const connectDB = require('../src/config/db');

describe('connectDB', () => {
  let logSpy;

  beforeEach(() => {
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('throws a clear error when MONGO_URI is missing', async () => {
    const connectSpy = jest.spyOn(mongoose, 'connect');

    await expect(connectDB(undefined)).rejects.toThrow('MONGO_URI is not defined');
    expect(connectSpy).not.toHaveBeenCalled();
  });

  it('connects with the given URI and a server selection timeout', async () => {
    const uri = 'mongodb://127.0.0.1:27017/proofloop_test';
    const fakeConn = { connection: { host: '127.0.0.1', name: 'proofloop_test' } };
    const connectSpy = jest.spyOn(mongoose, 'connect').mockResolvedValue(fakeConn);

    const result = await connectDB(uri);

    expect(connectSpy).toHaveBeenCalledWith(uri, { serverSelectionTimeoutMS: 5000 });
    expect(result).toBe(fakeConn);
    expect(logSpy).toHaveBeenCalledWith('MongoDB connected: 127.0.0.1/proofloop_test');
  });

  it('passes connection failures to the caller', async () => {
    jest.spyOn(mongoose, 'connect').mockRejectedValue(new Error('connection refused'));

    await expect(connectDB('mongodb://127.0.0.1:1/nowhere')).rejects.toThrow('connection refused');
  });
});
