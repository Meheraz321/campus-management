import { MongoClient, Db } from 'mongodb';

declare global {
  var _mongoClient: MongoClient | undefined;
  var _mongoDb: Db | undefined;
  var _mongoChecked: boolean | undefined;
  var _mongoInitPromise: Promise<Db | null> | undefined;
  var _mongoNotice: string | undefined;
  var _mongoLastAttempt: number | undefined;
}

const DEFAULT_DB_NAME = 'educampus';

function normalizeMongoUri(raw?: string): string {
  let uri = (raw || '').trim();
  if (
    (uri.startsWith('"') && uri.endsWith('"')) ||
    (uri.startsWith("'") && uri.endsWith("'"))
  ) {
    uri = uri.slice(1, -1).trim();
  }
  return uri;
}

function extractDbNameFromUri(uri: string): string | null {
  try {
    const withoutQuery = uri.split('?')[0];
    const schemeIdx = withoutQuery.indexOf('://');
    if (schemeIdx === -1) return null;
    const afterScheme = withoutQuery.slice(schemeIdx + 3);
    const slashIdx = afterScheme.indexOf('/');
    if (slashIdx === -1) return null;
    const dbPart = afterScheme.slice(slashIdx + 1).trim();
    return dbPart || null;
  } catch {
    return null;
  }
}

function summarizeMongoFailure(err: any): string {
  const msg = String(err?.message || err || '');
  if (msg.includes('SSL alert number 80') || msg.includes('tlsv1 alert internal error')) {
    return 'MongoDB TLS handshake was rejected by the server (SSL alert 80). If using MongoDB Atlas from Cloud Run, add 0.0.0.0/0 under Atlas Security -> Network Access and verify your cluster is active.';
  }
  if (msg.includes('Authentication failed') || msg.includes('bad auth')) {
    return 'MongoDB authentication failed. Verify username and URL-encoded password in MONGODB_URI.';
  }
  if (msg.includes('ENOTFOUND') || msg.includes('querySrv')) {
    return 'MongoDB host could not be resolved via DNS. Verify the cluster hostname in MONGODB_URI.';
  }
  if (msg.includes('ECONNREFUSED') || msg.includes('timed out') || msg.includes('Server selection timed out')) {
    return 'MongoDB server is unreachable or timed out from this environment.';
  }
  return 'MongoDB connection could not be established.';
}

async function ensureIndexes(db: Db): Promise<void> {
  try {
    await Promise.all([
      db.collection('users').createIndex({ uid: 1 }, { unique: true }),
      db.collection('users').createIndex({ email: 1 }),
      db.collection('users').createIndex({ identifier: 1 }),
      db.collection('teachers').createIndex({ id: 1 }, { unique: true }),
      db.collection('students').createIndex({ id: 1 }, { unique: true }),
      db.collection('departments').createIndex({ id: 1 }, { unique: true }),
      db.collection('subjects').createIndex({ id: 1 }, { unique: true }),
      db.collection('routines').createIndex({ id: 1 }, { unique: true }),
      db.collection('exam_schedules').createIndex({ id: 1 }, { unique: true }),
      db.collection('notices').createIndex({ id: 1 }, { unique: true }),
      db.collection('assignments').createIndex({ id: 1 }, { unique: true }),
      db.collection('assignment_submissions').createIndex({ id: 1 }, { unique: true }),
      db.collection('study_materials').createIndex({ id: 1 }, { unique: true }),
      db.collection('attendance_records').createIndex({ id: 1 }, { unique: true }),
      db.collection('attendance_records').createIndex({ attendanceKey: 1 }, { unique: true, sparse: true }),
      db.collection('attendance_records').createIndex({ date: 1, subjectCode: 1 }),
      db.collection('attendance_records').createIndex({ departmentCode: 1, semesterNumber: 1, subjectKey: 1, date: 1 }),
      db.collection('attendance_records').createIndex({ studentId: 1, date: 1 }),
      db.collection('teacher_class_assignments').createIndex({ id: 1 }, { unique: true }),
      db.collection('teacher_class_assignments').createIndex({ allocationKey: 1 }, { unique: true, sparse: true }),
      db.collection('teacher_class_assignments').createIndex({ departmentCode: 1, semester: 1 }),
      db.collection('teacher_class_assignments').createIndex({ teacherId: 1 }),
      db.collection('teacher_class_assignments').createIndex({ departmentCode: 1, semesterNumber: 1, shift: 1, section: 1 }),
      db.collection('results').createIndex({ id: 1 }, { unique: true }),
      db.collection('fees').createIndex({ id: 1 }, { unique: true }),
      db.collection('leave_requests').createIndex({ id: 1 }, { unique: true }),
      db.collection('events').createIndex({ id: 1 }, { unique: true }),
      db.collection('chat_messages').createIndex({ id: 1 }, { unique: true }),
      db.collection('notifications').createIndex({ id: 1 }, { unique: true }),
      db.collection('system_logs').createIndex({ id: 1 }, { unique: true }),
      db.collection('system_settings').createIndex({ id: 1 }, { unique: true }),
    ]);
  } catch (err) {
    console.info('MongoDB index initialization notice:', err);
  }
}

export async function initMongoDb(): Promise<Db | null> {
  if (global._mongoDb) return global._mongoDb;
  if (global._mongoInitPromise) return global._mongoInitPromise;

  global._mongoLastAttempt = Date.now();
  global._mongoInitPromise = (async () => {
    const explicitUri = normalizeMongoUri(process.env.MONGODB_URI);
    const hasSql = Boolean(process.env.SQL_HOST);

    // Do not attempt localhost:27017 automatically unless MONGODB_URI is explicitly provided
    const uriToUse = explicitUri;
    if (!uriToUse) {
      global._mongoChecked = true;
      global._mongoNotice = undefined;
      return null;
    }

    if (!uriToUse.startsWith('mongodb://') && !uriToUse.startsWith('mongodb+srv://')) {
      global._mongoChecked = true;
      global._mongoNotice = 'Invalid MONGODB_URI scheme (must start with mongodb:// or mongodb+srv://).';
      if (hasSql) {
        console.info(`${global._mongoNotice} Using Cloud SQL PostgreSQL.`);
      } else {
        console.warn(`${global._mongoNotice} Using in-memory store.`);
      }
      return null;
    }

    const dbName =
      (process.env.MONGODB_DB_NAME || '').trim() ||
      extractDbNameFromUri(uriToUse) ||
      DEFAULT_DB_NAME;

    let client: MongoClient | undefined;
    try {
      client = new MongoClient(uriToUse, {
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
        family: 4,
      });
      await client.connect();
      const db = client.db(dbName);
      await db.command({ ping: 1 });
      await ensureIndexes(db);

      global._mongoClient = client;
      global._mongoDb = db;
      global._mongoChecked = true;
      global._mongoNotice = undefined;
      console.log(`Connected to MongoDB database: "${dbName}"`);
      return db;
    } catch (err: any) {
      if (client) {
        await client.close().catch(() => {});
      }
      global._mongoChecked = true;
      const reason = summarizeMongoFailure(err);
      global._mongoNotice = reason;
      if (hasSql) {
        console.info(`${reason} Falling back to Cloud SQL PostgreSQL.`);
      } else {
        console.warn(`${reason} Falling back to in-memory store.`);
      }
      return null;
    } finally {
      global._mongoInitPromise = undefined;
    }
  })();

  return global._mongoInitPromise;
}

export async function getMongoDb(): Promise<Db | null> {
  if (global._mongoDb) return global._mongoDb;
  if (!global._mongoChecked) {
    return initMongoDb();
  }
  const hasExplicitUri = Boolean(normalizeMongoUri(process.env.MONGODB_URI));
  const lastAttempt = global._mongoLastAttempt || 0;
  if (hasExplicitUri && Date.now() - lastAttempt > 60_000) {
    return initMongoDb();
  }
  return null;
}

export function isMongoActive(): boolean {
  return Boolean(global._mongoDb);
}

export function getActiveDatabaseType(): 'mongodb' | 'cloudsql-postgresql' | 'in-memory' {
  if (global._mongoDb) return 'mongodb';
  if (process.env.SQL_HOST || process.env.DATABASE_URL) return 'cloudsql-postgresql';
  return 'in-memory';
}

export function getMongoNotice(): string | undefined {
  return global._mongoNotice;
}

