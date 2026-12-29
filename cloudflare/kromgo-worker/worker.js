// Cloudflare Worker that relays kromgo badges, so the README never names the cluster's domain.
// Deployed by hand in the Cloudflare dashboard; Flux does not manage this file.
// Needs one secret, ORIGIN, set to the kromgo URL (https://kromgo.<secret-domain>).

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

const reply = (status, text) =>
  new Response(text, { status, headers: { "cache-control": "no-store" } });

export default {
  async fetch(request, env) {
    const id = new URL(request.url).pathname.slice(1);
    if (!BADGES.has(id)) return reply(404, "Not found");

    // Errors and redirects are replaced, so nothing from the origin can reveal its hostname.
    try {
      const res = await fetch(`${env.ORIGIN}/badges/${id}`, { redirect: "manual" });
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
