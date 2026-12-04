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


export async function bootstrapExistingImageWordsCanary(env) {
  await ensureCoreSchema(env);

  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS product_manifests (
      product_key TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      manifest_version INTEGER NOT NULL DEFAULT 1,
      manifest_json TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS stripe_product_mappings (
      mapping_key TEXT PRIMARY KEY,
      product_key TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS job_context (
      job_id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      parent_job_id TEXT,
      deliverable_id TEXT,
      product_key TEXT NOT NULL,
      deliverable_type TEXT NOT NULL,
      component_type TEXT,
      requested_lane TEXT NOT NULL,
      job_role TEXT NOT NULL,
      counts_toward_expected INTEGER NOT NULL DEFAULT 1,
      request_type TEXT NOT NULL DEFAULT 'new',
      sequence_index INTEGER NOT NULL DEFAULT 1,
      delivery_order INTEGER NOT NULL DEFAULT 1,
      manifest_version INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'awaiting_intake',
      intake_status TEXT NOT NULL DEFAULT 'pending',
      production_claim_id TEXT,
      production_claimed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS intake_submissions (
      submission_id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL,
      order_id TEXT NOT NULL,
      job_id TEXT,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS shopping_intents (
      intent_id TEXT PRIMARY KEY,
      audience TEXT,
      niches_json TEXT NOT NULL DEFAULT '[]',
      needs_json TEXT NOT NULL DEFAULT '[]',
      goal TEXT,
      brief_json TEXT NOT NULL DEFAULT '{}',
      selected_product_key TEXT NOT NULL,
      source TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      order_id TEXT,
      checkout_session_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      consumed_at TEXT
    )`)
  ]);

  const orderId = "ord_c8599be30e01fe8019f010b7";
  const jobId = "job_4e3d9dfce1ff48a818ac5c1a";
  const deliverableId = "del_4e3d9dfce1ff48a818ac5c1a";
  const customerId = "cust_fba15284aebbc7fb27b91204";
  const intentId = "intent_V93wqK8Y6Reob2Lg_YPBjlpn";
  const submissionId = "intake_22a961bbbe6374cea49c17cc";

  const brief = {
    promotion_subject: "Realistic, affordable beauty content for everyday women who want simple makeup and skincare ideas that are practical and easy to follow.",
    brand_summary: "I create relatable Beauty / Skincare content for women who enjoy makeup and skincare but do not want complicated routines or to buy every viral product. I share realistic routines, affordable beauty finds, honest product opinions and simple everyday tips.",
    key_message: "Beauty does not have to be complicated or expensive. Small changes to your routine can make everyday makeup and skincare feel easier, more achievable and more enjoyable.",
    platforms: ["TikTok"],
    cta: "Follow my page for realistic beauty routines, honest product finds and simple everyday beauty ideas.",
    destination_url: "https://makeyoustop.com",
    extra_notes: "Keep it relatable and useful for everyday beauty audiences. I am happy for Make You Stop to decide the strongest creative angle and visual treatment."
  };

  const manifest = {
    product_key: "image_words",
    display_name: "Image / Words",
    manifest_version: 1,
    jobs: [
      {
        job_key: "image_words",
        role: "primary",
        deliverable_type: "image_words",
        requested_lane: "Image / Words",
        counts_toward_expected: true,
        sequence_index: 1,
        delivery_order: 1,
        intake_type: "creative_brief"
      }
    ]
  };

  const intakePayload = {
    source: "storefront_pre_payment_brief",
    audience: "creator",
    niches: ["Beauty / Skincare"],
    needs: [],
    goal: null,
    product_key: "image_words",
    brief
  };

  await env.DB.batch([
    env.DB.prepare(`INSERT INTO customers (
      customer_id, email, customer_email, name, status, source, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'active', 'website', datetime('now'), datetime('now'))
    ON CONFLICT(customer_id) DO UPDATE SET
      email=excluded.email,
      customer_email=excluded.customer_email,
      updated_at=datetime('now')`).bind(customerId, "hello@makeyoustop.com", "hello@makeyoustop.com", "Make You Stop"),

    env.DB.prepare(`INSERT INTO orders (
      order_id, customer_id, brand_id, customer_email, product_key, product_selected,
      status, expected_deliverables, completed_deliverables, delivery_email_sent_at,
      expected_manifest_json, storefront_intake, submission_id, intake_status, source,
      created_at, updated_at
    ) VALUES (?, ?, NULL, ?, 'image_words', 'Image / Words', 'in_progress', 1, 0, NULL, ?, 1, ?, 'complete', 'website', datetime('now'), datetime('now'))
    ON CONFLICT(order_id) DO UPDATE SET
      customer_id=excluded.customer_id,
      customer_email=excluded.customer_email,
      product_key='image_words',
      product_selected='Image / Words',
      expected_deliverables=1,
      expected_manifest_json=excluded.expected_manifest_json,
      storefront_intake=1,
      submission_id=excluded.submission_id,
      intake_status='complete',
      updated_at=datetime('now')`).bind(orderId, customerId, "hello@makeyoustop.com", JSON.stringify(manifest), submissionId),

    env.DB.prepare(`INSERT INTO jobs (
      job_id, order_id, parent_job_id, deliverable_id, customer_id, brand_id,
      product_key, deliverable_type, component_type, requested_lane, request_type,
      status, intake_status, storefront_intake, submission_id, sequence_index,
      delivery_order, created_at, updated_at
    ) VALUES (?, ?, NULL, ?, ?, NULL, 'image_words', 'image_words', NULL, 'image_words', 'new', 'complete', 'complete', 1, ?, 1, 1, datetime('now'), datetime('now'))
    ON CONFLICT(job_id) DO UPDATE SET
      order_id=excluded.order_id,
      deliverable_id=excluded.deliverable_id,
      customer_id=excluded.customer_id,
      product_key='image_words',
      requested_lane='image_words',
      intake_status='complete',
      storefront_intake=1,
      submission_id=excluded.submission_id,
      updated_at=datetime('now')`).bind(jobId, orderId, deliverableId, customerId, submissionId),

    env.DB.prepare(`INSERT INTO job_context (
      job_id, order_id, parent_job_id, deliverable_id, product_key, deliverable_type,
      component_type, requested_lane, job_role, counts_toward_expected, request_type,
      sequence_index, delivery_order, manifest_version, status, intake_status,
      production_claim_id, production_claimed_at, created_at, updated_at
    ) VALUES (?, ?, NULL, ?, 'image_words', 'image_words', NULL, 'image_words', 'primary', 1, 'new', 1, 1, 1, 'complete', 'complete', 'production_job_4e3d9dfce1ff48a818ac5c1a', datetime('now'), datetime('now'), datetime('now'))
    ON CONFLICT(job_id) DO UPDATE SET
      order_id=excluded.order_id,
      deliverable_id=excluded.deliverable_id,
      product_key='image_words',
      requested_lane='image_words',
      job_role='primary',
      counts_toward_expected=1,
      request_type='new',
      sequence_index=1,
      delivery_order=1,
      manifest_version=1,
      status='complete',
      intake_status='complete',
      production_claim_id='production_job_4e3d9dfce1ff48a818ac5c1a',
      updated_at=datetime('now')`).bind(jobId, orderId, deliverableId),

    env.DB.prepare(`INSERT INTO shopping_intents (
      intent_id, audience, niches_json, needs_json, goal, brief_json,
      selected_product_key, source, active, order_id, checkout_session_id,
      created_at, expires_at, consumed_at
    ) VALUES (?, 'creator', ?, '[]', NULL, ?, 'image_words', 'website', 1, ?, NULL, datetime('now'), '2027-12-31T23:59:59Z', datetime('now'))
    ON CONFLICT(intent_id) DO UPDATE SET
      audience='creator',
      niches_json=excluded.niches_json,
      brief_json=excluded.brief_json,
      selected_product_key='image_words',
      source='website',
      order_id=excluded.order_id`).bind(intentId, JSON.stringify(["Beauty / Skincare"]), JSON.stringify(brief), orderId),

    env.DB.prepare(`INSERT INTO intake_submissions (
      submission_id, token_hash, order_id, job_id, payload_json, created_at
    ) VALUES (?, 'storefront', ?, ?, ?, datetime('now'))
    ON CONFLICT(submission_id) DO UPDATE SET
      order_id=excluded.order_id,
      job_id=excluded.job_id,
      payload_json=excluded.payload_json`).bind(submissionId, orderId, jobId, JSON.stringify(intakePayload)),

    env.DB.prepare(`INSERT INTO product_manifests (
      product_key, display_name, manifest_version, manifest_json, active, created_at, updated_at
    ) VALUES ('image_words', 'Image / Words', 1, ?, 1, datetime('now'), datetime('now'))
    ON CONFLICT(product_key) DO UPDATE SET
      display_name='Image / Words',
      manifest_version=1,
      manifest_json=excluded.manifest_json,
      active=1,
      updated_at=datetime('now')`).bind(JSON.stringify(manifest)),

    env.DB.prepare(`INSERT INTO stripe_product_mappings (
      mapping_key, product_key, active, created_at, updated_at
    ) VALUES ('price:price_1UZ94DBG3Bv4a9Nr4bM8aB6X', 'image_words', 1, datetime('now'), datetime('now'))
    ON CONFLICT(mapping_key) DO UPDATE SET product_key='image_words', active=1, updated_at=datetime('now')`),

    env.DB.prepare(`INSERT INTO stripe_product_mappings (
      mapping_key, product_key, active, created_at, updated_at
    ) VALUES ('product:prod_VaJhqJY7VC3kug', 'image_words', 1, datetime('now'), datetime('now'))
    ON CONFLICT(mapping_key) DO UPDATE SET product_key='image_words', active=1, updated_at=datetime('now')`)
  ]);

  return {
    success: true,
    migrated: true,
    order_id: orderId,
    job_id: jobId,
    deliverable_id: deliverableId,
    product_key: "image_words",
    requested_lane: "image_words",
    intake_status: "complete",
    source: "existing_paid_storefront_order"
  };
}
