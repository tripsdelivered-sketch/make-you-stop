// Core D1 compatibility bootstrap for Make You Stop.
// Additive only: creates missing tables/indexes required by the current Worker + Make contracts.
// It does not delete, truncate, rename, or overwrite existing data.

export async function ensureCoreSchema(env) {
  if (!env.DB) throw new Error("D1 binding is not configured");

  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS customers (
      customer_id TEXT PRIMARY KEY,
      email TEXT,
      customer_email TEXT,
      first_name TEXT,
      last_name TEXT,
      name TEXT,
      stripe_customer_id TEXT,
      status TEXT,
      source TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(email)"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS brands (
      brand_id TEXT PRIMARY KEY,
      customer_id TEXT,
      brand_name TEXT,
      website_url TEXT,
      website TEXT,
      brand_context TEXT,
      approved_claims TEXT,
      source TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_brands_customer ON brands(customer_id)"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS orders (
      order_id TEXT PRIMARY KEY,
      customer_id TEXT,
      brand_id TEXT,
      customer_email TEXT,
      stripe_checkout_session_id TEXT,
      checkout_session_id TEXT,
      stripe_payment_intent_id TEXT,
      stripe_customer_id TEXT,
      payment_status TEXT,
      amount_total INTEGER,
      currency TEXT,
      product_key TEXT,
      product_selected TEXT,
      status TEXT NOT NULL DEFAULT 'awaiting_intake',
      expected_deliverables INTEGER NOT NULL DEFAULT 1,
      completed_deliverables INTEGER NOT NULL DEFAULT 0,
      delivery_email_sent_at TEXT,
      expected_manifest_json TEXT,
      storefront_intake INTEGER NOT NULL DEFAULT 0,
      submission_id TEXT,
      intake_status TEXT,
      source TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_orders_checkout ON orders(stripe_checkout_session_id)"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS jobs (
      job_id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      parent_job_id TEXT,
      deliverable_id TEXT,
      customer_id TEXT,
      brand_id TEXT,
      product_key TEXT,
      deliverable_type TEXT,
      component_type TEXT,
      requested_lane TEXT,
      request_type TEXT,
      status TEXT,
      intake_status TEXT,
      storefront_intake INTEGER NOT NULL DEFAULT 0,
      submission_id TEXT,
      sequence_index INTEGER NOT NULL DEFAULT 1,
      delivery_order INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_jobs_order ON jobs(order_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status)"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS deliverables (
      deliverable_id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      job_id TEXT,
      parent_job_id TEXT,
      deliverable_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      file_url TEXT,
      display_name TEXT,
      delivery_order INTEGER NOT NULL DEFAULT 1,
      content_text TEXT,
      content_json TEXT,
      r2_key TEXT,
      mime_type TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_deliverables_order ON deliverables(order_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_deliverables_job ON deliverables(job_id)"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS assets (
      asset_id TEXT PRIMARY KEY,
      order_id TEXT,
      job_id TEXT,
      customer_id TEXT,
      brand_id TEXT,
      source_type TEXT,
      source_ref TEXT,
      original_name TEXT,
      r2_key TEXT,
      mime_type TEXT,
      size_bytes INTEGER,
      reuse_permission TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_assets_order ON assets(order_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_assets_brand ON assets(brand_id)")
  ]);

  return true;
}
