import http from "node:http";
import { readFileSync } from "node:fs";
import pg from "pg";
import { createGeoResolver, createPublicIntakeHandler } from "./app.mjs";

const { Pool } = pg;
const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT || 3010);
const DATABASE_URL = process.env.PUBLIC_DATABASE_URL;
const PUBLIC_HOST = process.env.PUBLIC_HOST;
const DATABASE_SSL = process.env.DATABASE_SSL || "disable";
const DATABASE_CA_FILE = process.env.PUBLIC_DATABASE_CA_FILE;

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65_535) throw new Error("PORT must be an integer from 1 to 65535.");
if (!DATABASE_URL) throw new Error("PUBLIC_DATABASE_URL is required.");
if (!PUBLIC_HOST) throw new Error("PUBLIC_HOST is required.");
if (DATABASE_SSL !== "disable" && DATABASE_SSL !== "verify-full") {
  throw new Error("DATABASE_SSL must be disable or verify-full.");
}

let parsedDatabaseUrl;
try {
  parsedDatabaseUrl = new URL(DATABASE_URL);
} catch {
  // Never let Node include a malformed connection string (and its password)
  // in an uncaught URL parser diagnostic.
  throw new Error("PUBLIC_DATABASE_URL is invalid.");
}
if (parsedDatabaseUrl.protocol !== "postgres:" && parsedDatabaseUrl.protocol !== "postgresql:") {
  throw new Error("PUBLIC_DATABASE_URL must use the PostgreSQL URL scheme.");
}
for (const key of parsedDatabaseUrl.searchParams.keys()) {
  if (key.toLowerCase().startsWith("ssl")) {
    throw new Error("Configure database TLS with DATABASE_SSL, not URL query parameters.");
  }
}

const ssl = DATABASE_SSL === "verify-full"
  ? {
      rejectUnauthorized: true,
      ...(DATABASE_CA_FILE ? { ca: readFileSync(DATABASE_CA_FILE, "utf8") } : {}),
    }
  : undefined;

const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 4,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl,
  application_name: "bitunix_ambassador_public_intake",
});
pool.on("error", () => {
  console.error("Unexpected idle database connection error.");
});

const insertColumns = [
  "application_id", "full_name", "uid", "email", "market", "latam_country", "city", "language",
  "contact_method", "contact_account", "account_type", "community_size", "monthly_invites",
  "introduction", "methods", "channels", "referral_preference", "referral_acknowledged",
  "privacy_consent", "rule_consent", "submission_ip", "ip_country_code", "ip_country_name",
  "ip_region", "ip_city", "ip_geo_source", "expected_country_code", "country_match_status",
  "ip_geo_checked_at",
];

async function verifyDatabaseBoundary() {
  const result = await pool.query(
    `SELECT
      current_user = 'bitunix_ambassador_public' AS correct_role,
      (SELECT bool_and(has_column_privilege(current_user, 'public.ambassador_applications', column_name, 'INSERT'))
       FROM unnest($1::text[]) AS required(column_name)) AS can_insert_required_columns,
      NOT has_table_privilege(current_user, 'public.ambassador_applications', 'INSERT') AS cannot_insert_unlisted_columns,
      NOT has_table_privilege(current_user, 'public.ambassador_applications', 'SELECT') AS cannot_select,
      NOT has_table_privilege(current_user, 'public.ambassador_applications', 'UPDATE') AS cannot_update,
      NOT has_table_privilege(current_user, 'public.ambassador_applications', 'DELETE') AS cannot_delete,
      NOT has_table_privilege(current_user, 'public.ambassador_applications', 'TRUNCATE') AS cannot_truncate,
      has_sequence_privilege(current_user, 'public.ambassador_applications_id_seq', 'USAGE') AS can_use_insert_sequence,
      NOT has_schema_privilege(current_user, 'public', 'CREATE') AS cannot_create_in_schema,
      NOT has_database_privilege(current_user, current_database(), 'CREATE') AS cannot_create_in_database,
      NOT has_database_privilege(current_user, current_database(), 'TEMPORARY') AS cannot_create_temporary_tables,
      NOT pg_has_role(current_user, 'pg_read_all_data', 'MEMBER') AS cannot_inherit_read_all,
      NOT pg_has_role(current_user, 'pg_write_all_data', 'MEMBER') AS cannot_inherit_write_all,
      NOT EXISTS (
        SELECT 1
        FROM information_schema.columns public_column
        WHERE public_column.table_schema = 'public'
          AND (
            has_column_privilege(
              current_user,
              format('%I.%I', public_column.table_schema, public_column.table_name),
              public_column.column_name,
              'SELECT'
            )
            OR has_column_privilege(
              current_user,
              format('%I.%I', public_column.table_schema, public_column.table_name),
              public_column.column_name,
              'UPDATE'
            )
            OR has_column_privilege(
              current_user,
              format('%I.%I', public_column.table_schema, public_column.table_name),
              public_column.column_name,
              'REFERENCES'
            )
            OR (
              has_column_privilege(
                current_user,
                format('%I.%I', public_column.table_schema, public_column.table_name),
                public_column.column_name,
                'INSERT'
              )
              AND NOT (
                public_column.table_name = 'ambassador_applications'
                AND public_column.column_name = ANY($1::text[])
              )
            )
          )
      ) AS cannot_access_other_columns,
      NOT EXISTS (
        SELECT 1
        FROM pg_class relation
        JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
        WHERE namespace.nspname = 'public'
          AND relation.relkind IN ('r', 'p', 'v', 'm', 'f')
          AND (
            has_table_privilege(current_user, relation.oid, 'DELETE')
            OR has_table_privilege(current_user, relation.oid, 'TRUNCATE')
            OR has_table_privilege(current_user, relation.oid, 'TRIGGER')
            OR has_table_privilege(current_user, relation.oid, 'REFERENCES')
          )
      ) AS cannot_modify_public_relations,
      NOT EXISTS (
        SELECT 1
        FROM pg_class sequence_definition
        JOIN pg_namespace namespace ON namespace.oid = sequence_definition.relnamespace
        WHERE namespace.nspname = 'public'
          AND sequence_definition.relkind = 'S'
          AND (
            sequence_definition.relname <> 'ambassador_applications_id_seq'
            AND (
              has_sequence_privilege(current_user, sequence_definition.oid, 'USAGE')
              OR has_sequence_privilege(current_user, sequence_definition.oid, 'SELECT')
              OR has_sequence_privilege(current_user, sequence_definition.oid, 'UPDATE')
            )
            OR sequence_definition.relname = 'ambassador_applications_id_seq'
            AND (
              has_sequence_privilege(current_user, sequence_definition.oid, 'SELECT')
              OR has_sequence_privilege(current_user, sequence_definition.oid, 'UPDATE')
            )
          )
      ) AS cannot_access_other_sequences,
      NOT EXISTS (
        SELECT 1
        FROM pg_class relation
        JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
        WHERE namespace.nspname = 'public'
          AND relation.relowner = (SELECT oid FROM pg_roles WHERE rolname = current_user)
      ) AS cannot_own_public_relations,
      NOT EXISTS (
        SELECT 1
        FROM pg_namespace namespace
        WHERE namespace.nspname = 'public'
          AND namespace.nspowner = (SELECT oid FROM pg_roles WHERE rolname = current_user)
      ) AS cannot_own_public_schema,
      NOT EXISTS (
        SELECT 1
        FROM pg_proc function_definition
        JOIN pg_namespace function_schema ON function_schema.oid = function_definition.pronamespace
        WHERE function_schema.nspname = 'public'
          AND has_function_privilege(current_user, function_definition.oid, 'EXECUTE')
      ) AS cannot_execute_public_functions`,
    [insertColumns],
  );
  const boundary = result.rows[0];
  if (!boundary || Object.values(boundary).some((value) => value !== true)) {
    throw new Error("The public database role does not satisfy the write-only boundary.");
  }
}

async function insertApplication({ id, input, geo }) {
  await pool.query(
    `INSERT INTO public.ambassador_applications (
      application_id, full_name, uid, email, market, latam_country, city, language,
      contact_method, contact_account, account_type, community_size, monthly_invites,
      introduction, methods, channels, referral_preference, referral_acknowledged,
      privacy_consent, rule_consent, submission_ip, ip_country_code, ip_country_name,
      ip_region, ip_city, ip_geo_source, expected_country_code, country_match_status,
      ip_geo_checked_at
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
      NULLIF($21,'')::inet,$22,$23,$24,$25,$26,$27,$28,$29
    )`,
    [
      id, input.fullName, input.uid, input.email, input.market, input.latamCountry,
      input.city, input.language, input.contactMethod, input.contactAccount, input.accountType,
      input.communitySize, input.monthlyInvites, input.introduction, input.methods,
      input.channels, input.referralPreference, input.referralAcknowledged,
      input.privacyConsent, input.ruleConsent, geo.ip, geo.countryCode, geo.countryName,
      geo.region, geo.city, geo.source, geo.expected, geo.status, geo.checkedAt,
    ],
  );
}

const handler = createPublicIntakeHandler({
  expectedHost: PUBLIC_HOST,
  insertApplication,
  healthCheck: verifyDatabaseBoundary,
  resolveGeo: createGeoResolver(process.env.PUBLIC_IP_GEO_ENDPOINT?.trim() || ""),
});
const server = http.createServer(handler);

server.requestTimeout = 10_000;
server.headersTimeout = 12_000;
server.keepAliveTimeout = 5_000;
server.maxRequestsPerSocket = 50;

server.listen(PORT, HOST, () => {
  console.log(`Bitunix public application intake listening on http://${HOST}:${PORT}`);
});

let closing = false;
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
