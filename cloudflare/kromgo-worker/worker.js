// Cloudflare Worker that relays kromgo badges, so the README never names the cluster's domain.
// Deployed with `npx wrangler deploy` from this folder; Flux does not manage it.
// It reaches kromgo through the Cloudflare Tunnel with a Workers VPC binding (see wrangler.jsonc.example),
// so kromgo needs no public hostname. Going through one, Bot Fight Mode challenged the request.

// Keep in step with the badge ids in kubernetes/apps/observability/kromgo/app/helmrelease.yaml
const BADGES = new Set([
  "talos_version",
  "kubernetes_version",
  "flux_version",
  "cluster_age",
  "cluster_uptime",
  "cluster_node_count",
  "cluster_pod_count",
  "cluster_cpu_usage",
  "cluster_memory_usage",
  "ups_load",
  "cluster_alert_count",
]);

// kromgo's address inside the cluster. The VPC Service decides where the request actually goes.
const KROMGO_URL = "http://kromgo.observability.svc.cluster.local:8080";

const reply = (status, text) =>
  new Response(text, { status, headers: { "cache-control": "no-store" } });

export default {
  async fetch(request, env) {
    const id = new URL(request.url).pathname.slice(1);
    if (!BADGES.has(id)) return reply(404, "Not found");

    // Errors and redirects are replaced, so nothing from inside the cluster leaks through.
    try {
      const res = await env.KROMGO.fetch(`${KROMGO_URL}/badges/${id}`, { redirect: "manual" });
      if (!res.ok) return reply(502, "Unavailable");

      return new Response(res.body, {
        headers: {
          "content-type": res.headers.get("content-type") ?? "image/svg+xml",
          "cache-control": "public, max-age=300",
        },
      });
    } catch {
      return reply(502, "Unavailable");
    }
  },
};
