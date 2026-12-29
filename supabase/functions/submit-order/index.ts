import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const orderRateLimitSecret = Deno.env.get("ORDER_RATE_LIMIT_SECRET");

if (!supabaseUrl || !serviceRoleKey || !orderRateLimitSecret || !/^[0-9a-f]{64}$/i.test(orderRateLimitSecret)) {
  throw new Error("Supabase server environment or order rate-limit secret is not configured.");
}

const adminClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

function requiredText(value: unknown, maximum: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= maximum;
}

async function hashClientIp(ip: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(orderRateLimitSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ip));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function readBoundedBody(request: Request, maximumBytes: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytesRead = 0;
  let body = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytesRead += value.byteLength;
    if (bytesRead > maximumBytes) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
  return body + decoder.decode();
}

Deno.serve(async request => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Use POST to submit an order." }, 405);
  }

  let body: string | null;
  try {
    body = await readBoundedBody(request, 32_000);
  } catch {
    return jsonResponse({ error: "The order request could not be read." }, 400);
  }
  if (body === null) {
    return jsonResponse({ error: "The order request is too large." }, 413);
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(body);
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      return jsonResponse({ error: "The order request must contain a JSON object." }, 400);
    }
  } catch {
    return jsonResponse({ error: "The order request must contain valid JSON." }, 400);
  }

  if (!requiredText(payload.customer_name, 160)
      || !requiredText(payload.phone, 40)
      || !requiredText(payload.delivery_address, 1000)
      || !requiredText(payload.district, 120)
      || (payload.email != null && (typeof payload.email !== "string" || payload.email.length > 320))
      || (payload.notes != null && (typeof payload.notes !== "string" || payload.notes.length > 2000))
      || !Array.isArray(payload.items)
      || payload.items.length < 1
      || payload.items.length > 50
      || typeof payload.submission_key !== "string"
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.submission_key)) {
    return jsonResponse({ error: "Please check the required customer and delivery details." }, 400);
  }

  const clientIp = request.headers.get("cf-connecting-ip")?.trim();
  if (!clientIp || clientIp.length > 64 || !/^[0-9a-f:.]+$/i.test(clientIp)) {
    console.error("submit-order received no trusted client IP header");
    return jsonResponse({ error: "Order submission is temporarily unavailable." }, 503);
  }

  const items = payload.items;
  const isValidItems = items.every(item =>
    item !== null
    && typeof item === "object"
    && typeof item.product_id === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.product_id)
    && Number.isInteger(item.quantity)
    && item.quantity >= 1
    && item.quantity <= 99
  );
  if (!isValidItems) {
    return jsonResponse({ error: "One or more product quantities are invalid." }, 400);
  }

  const { data, error } = await adminClient.rpc("submit_order", {
    p_customer_name: payload.customer_name.trim(),
    p_phone: payload.phone.trim(),
    p_email: typeof payload.email === "string" ? payload.email.trim() || null : null,
    p_delivery_address: payload.delivery_address.trim(),
    p_district: payload.district.trim(),
    p_notes: typeof payload.notes === "string" ? payload.notes.trim() : "",
    p_items: items.map(item => ({
      product_id: item.product_id,
      quantity: item.quantity
    })),
    p_submission_key: payload.submission_key,
    p_request_ip_hash: await hashClientIp(clientIp.toLowerCase())
  });

  if (error) {
    if (error.code === "22023") {
      return jsonResponse({ error: error.message }, 409);
    }
    console.error("submit-order RPC failed", error.code || "unknown");
    return jsonResponse({ error: "We could not submit this order. Please try again or contact the store." }, 500);
  }

  const order = Array.isArray(data) ? data[0] : data;
  if (order?.rate_limited) {
    return jsonResponse({ error: "Too many orders were submitted from this connection. Please wait a little and try again." }, 429);
  }
  if (!order?.order_number) {
    console.error("submit-order RPC returned no order number");
    return jsonResponse({ error: "We could not confirm the order. Please contact the store before retrying." }, 500);
  }

  return jsonResponse({
    order_number: order.order_number,
    subtotal: order.subtotal,
    delivery_fee: order.delivery_fee,
    total: order.total,
    order_status: order.order_status,
    payment_status: order.payment_status
  }, 201);
});
