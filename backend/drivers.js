const { DatabaseSync } = require('node:sqlite');
const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const path = require('node:path');

const derive = promisify(scrypt);
const hash = (password, salt) =>
  derive(password, salt, 32, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
const valid = (id) => typeof id === 'string' && /^[a-z0-9_-]{3,32}$/.test(id);

function openDrivers(file = path.join(process.env.BUSLINE_DATA_DIR || __dirname, 'drivers.sqlite'), admin = false) {
  const db = new DatabaseSync(file);
  const table = admin ? 'admins' : 'drivers';
  db.exec(
    `CREATE TABLE IF NOT EXISTS ${table} (id TEXT PRIMARY KEY, salt TEXT NOT NULL, digest BLOB NOT NULL)`,
  );
  const lookup = db.prepare(`SELECT salt, digest FROM ${table} WHERE id = ?`);
  const dummySalt = randomBytes(16).toString('hex');
  return {
    list() {
      return db
        .prepare(`SELECT id FROM ${table} ORDER BY id`)
        .all()
        .map((row) => row.id);
    },
    async add(id, allowed = () => true) {
      if (!valid(id)) throw Error('Use 3 to 32 lowercase letters, numbers, underscores or hyphens.');
      if (lookup.get(id)) throw Error('This ID already exists.');
      const password = randomBytes(15).toString('base64url');
      const salt = randomBytes(16).toString('hex');
      const digest = await hash(password, salt);
      if (!allowed()) throw Error('Session ended.');
      if (!db.prepare(`INSERT OR IGNORE INTO ${table} VALUES (?, ?, ?)`).run(id, salt, digest).changes)
        throw Error('This ID already exists.');
      return password;
    },
    revoke(id) {
      return valid(id) && db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id).changes;
    },
    async verify(credentials) {
      const { id, password } = credentials || {};
      if (!valid(id) || typeof password !== 'string' || password.length > 128) return null;
      const row = lookup.get(id);
      const candidate = await hash(password, row?.salt ?? dummySalt);
      return row && timingSafeEqual(row.digest, candidate) ? { id, salt: row.salt } : null;
    },
    active(user) {
      return !!user && lookup.get(user.id)?.salt === user.salt;
    },
    close: () => db.close(),
  };
}

async function manage() {
  const [command, id] = process.argv.slice(2);
  const admin = command === 'add-admin' || command === 'revoke-admin';
  const accounts = openDrivers(undefined, admin);
  try {
    if (['add', 'add-admin'].includes(command) && id) {
      const password = await accounts.add(id);
      console.log(admin ? 'Admin ID' : 'Driver ID', id, '\nPassword (shown only once)', password);
    } else if (['revoke', 'revoke-admin'].includes(command) && id) {
      console.log(accounts.revoke(id) ? 'Access revoked.' : 'Account not found.');
    } else throw Error('Usage: node backend/drivers.js add|revoke|add-admin|revoke-admin <id>');
  } finally {
    accounts.close();
  }
}

if (require.main === module)
  manage().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
module.exports = { openDrivers };
