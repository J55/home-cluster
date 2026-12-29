<div align="center">

<img src="https://github.com/J55.png" align="center" width="144px" height="144px" alt="J55"/>

### 🚀 My Home Operations Repository 🚧

_... managed with Flux, Renovate, and GitHub Actions_ 🤖

</div>

<div align="center">

[![Discord](https://img.shields.io/discord/673534664354430999?label&logo=discord&logoColor=white&color=blue)](https://discord.gg/home-operations)&nbsp;&nbsp;
[![Talos](https://stats.j55.workers.dev/talos_version)](https://www.talos.dev)&nbsp;&nbsp;
[![Kubernetes](https://stats.j55.workers.dev/kubernetes_version)](https://kubernetes.io)&nbsp;&nbsp;
[![Flux](https://stats.j55.workers.dev/flux_version)](https://fluxcd.io)&nbsp;&nbsp;
[![Renovate](https://img.shields.io/badge/Renovate-enabled-blue?logo=renovate&logoColor=white)](./.renovaterc.json5)

</div>

<div align="center">

![Age](https://stats.j55.workers.dev/cluster_age)&nbsp;&nbsp;
![Uptime](https://stats.j55.workers.dev/cluster_uptime)&nbsp;&nbsp;
![Nodes](https://stats.j55.workers.dev/cluster_node_count)&nbsp;&nbsp;
![Pods](https://stats.j55.workers.dev/cluster_pod_count)&nbsp;&nbsp;
![CPU](https://stats.j55.workers.dev/cluster_cpu_usage)&nbsp;&nbsp;
![Memory](https://stats.j55.workers.dev/cluster_memory_usage)&nbsp;&nbsp;
![UPS load](https://stats.j55.workers.dev/ups_load)&nbsp;&nbsp;
![Alerts](https://stats.j55.workers.dev/cluster_alert_count)

</div>

---

## 💡 Overview

This is a mono repository for my home infrastructure and Kubernetes cluster. I try to follow Infrastructure as Code and GitOps practices: [Talos](https://www.talos.dev) runs the nodes, [Flux](https://github.com/fluxcd/flux2) keeps the cluster in step with this repository, [Renovate](https://github.com/renovatebot/renovate) keeps dependencies up to date, and [GitHub Actions](https://github.com/features/actions) checks changes before they land.

---

## ⛵ Kubernetes

The cluster has three Raspberry Pis as dedicated control plane nodes and three Intel NUCs as workers. The NUCs run both the workloads and the replicated block storage. A separate TrueNAS Scale server holds bulk media and backups.

### Core Components

- **Networking:** [cilium](https://github.com/cilium/cilium) provides eBPF networking with native routing, replaces `kube-proxy`, balances load in DSR mode, and announces `LoadBalancer` addresses to the UDM-Pro over BGP. [multus](https://github.com/k8snetworkplumbingwg/multus-cni) gives selected pods a second interface on another VLAN: Home Assistant and ESPHome on IoT, download clients on VPN. [envoy-gateway](https://github.com/envoyproxy/gateway) routes HTTP traffic with the Gateway API, [cloudflared](https://github.com/cloudflare/cloudflared) carries public traffic through a tunnel, and [external-dns](https://github.com/kubernetes-sigs/external-dns) keeps DNS records in sync.
- **Security and secrets:** [cert-manager](https://github.com/cert-manager/cert-manager) manages TLS certificates, [external-secrets](https://github.com/external-secrets/external-secrets) pulls application secrets from [1Password](https://1password.com), and [sops](https://github.com/getsops/sops) encrypts the Talos secrets kept in Git.
- **Storage and data:** [rook](https://github.com/rook/rook) provides Ceph block storage, [openebs](https://github.com/openebs/openebs) provides local volumes, [volsync](https://github.com/backube/volsync) with [kopia](https://github.com/kopia/kopia) backs up and restores volumes, and [cloudnative-pg](https://github.com/cloudnative-pg/cloudnative-pg) runs Postgres.
- **Observability:** [kube-prometheus-stack](https://github.com/prometheus-community/helm-charts/tree/main/charts/kube-prometheus-stack), [grafana-operator](https://github.com/grafana/grafana-operator), [victoria-logs](https://github.com/VictoriaMetrics/VictoriaLogs), and exporters for the UniFi network, UPS, and disks.
- **Operations:** [tuppr](https://github.com/home-operations/tuppr) upgrades Talos and Kubernetes, [spegel](https://github.com/spegel-org/spegel) mirrors container images between nodes, [reloader](https://github.com/stakater/Reloader) restarts workloads when their config changes, and the [Intel GPU resource driver](https://github.com/intel/intel-resource-drivers-for-kubernetes) shares the NUC iGPUs for transcoding.

### GitOps

[Flux](https://github.com/fluxcd/flux2) watches the [kubernetes](./kubernetes) folder and applies what is in Git to the cluster.

It searches `kubernetes/apps` recursively. In each directory it stops at the top-level `kustomization.yaml` and applies everything listed there, usually a namespace and one or more Flux kustomizations (`ks.yaml`). Each of those then applies an application's `HelmRelease` and related resources.

[Renovate](https://github.com/renovatebot/renovate) opens pull requests for dependency updates. Most minor, patch, and digest updates merge on their own. I review Talos and Kubernetes upgrades myself, and `tuppr` rolls them out once merged.

### Directories

```sh
📁 kubernetes
├── 📁 apps          # applications, grouped by namespace
├── 📁 components    # re-usable kustomize components
└── 📁 flux          # Flux entry point
📁 talos             # Talos machine config, rendered and applied with topf
📁 bootstrap         # helmfile releases needed before Flux takes over
📁 .taskfiles        # day-to-day and bootstrap tasks
```

| Namespace | What runs there |
|---|---|
| `default` | Media, downloads, and other everyday apps |
| `home` | Home Assistant, ESPHome, Zigbee2MQTT, Z-Wave JS UI, Mosquitto |
| `ai` | MCP servers, agent memory, text embeddings |
| `observability` | Metrics, logs, dashboards, exporters |
| `network` | Gateways, tunnel, DNS |

### Flux Workflow

Kustomizations can depend on each other, and Flux applies one only after its dependencies are healthy. Here `memini` waits for its database and its embeddings service, and the database waits for the CloudNativePG operator, image catalog, and backup plugin.

```mermaid
graph TD
  operator[Kustomization: cloudnative-pg]
  catalog[Kustomization: cloudnative-pg-catalog]
  plugin[Kustomization: cloudnative-pg-plugin]
  database[Kustomization: memini-database]
  embeddings[Kustomization: text-embeddings]
  app[Kustomization: memini]

  catalog -->|depends on| operator
  plugin -->|depends on| operator
  database -->|depends on| catalog
  database -->|depends on| plugin
  app -->|depends on| database
  app -->|depends on| embeddings
```

### VLANs

| VLAN | ID | Used for |
|---|---|---|
| Trusted | 10 | Personal devices |
| Servers | 20 | Kubernetes nodes and JetKVMs |
| Storage | 30 | galactus (NAS) |
| VPN | 40 | Traffic that leaves through a VPN |
| IoT | 50 | Smart home devices |
| Cameras | 60 | Cameras |

### DNS

Two instances of [ExternalDNS](https://github.com/kubernetes-sigs/external-dns) run in the cluster. One writes private records to the UDM-Pro with the [UniFi webhook provider](https://github.com/home-operations/external-dns-unifi-webhook), and the other writes public records to Cloudflare. AdGuard sits in front as the resolver for clients.

There are two gateways. Apps on `envoy-internal` are reachable only from my network. Apps on `envoy-external` are also published through the Cloudflare tunnel.

---

## 💾 Storage and Backups

| Data | Lives on | Backed up with |
|---|---|---|
| Application volumes | Rook-Ceph, three replicas across the NUCs | VolSync and Kopia, hourly, to the NAS |
| Postgres | Local volumes on the NUCs, two instances | CloudNativePG, daily plus WAL, to [Garage](https://garagehq.deuxfleurs.fr) on the NAS |

Apps that depend on the NAS scale to zero when it is unreachable, and come back when it returns.

---

## ☁️ Cloud Dependencies

Most things are self-hosted, but a few parts rely on outside services.

| Service | Use |
|---|---|
| [1Password](https://1password.com) | Secrets for External Secrets |
| [Backblaze B2](https://www.backblaze.com/cloud-storage) | Off-site S3 backups |
| [Cloudflare](https://www.cloudflare.com) | Domain, public DNS, and tunnel |
| [GitHub](https://github.com) | Hosting this repository and running CI |
| [Healthchecks.io](https://healthchecks.io) | Heartbeat monitoring for Alertmanager |
| [Pushover](https://pushover.net) | Alerts from Alertmanager |

---

## 🖥️ Hardware

### Compute

| Qty | Device | CPU | RAM | OS disk | Data disk | Role |
|---|---|---|---|---|---|---|
| 3 | Raspberry Pi 4 Model B | 4 cores | 8 GB | 240 GB Kingston A400 SSD (USB) | | Control plane |
| 3 | ASUS NUC 15 Pro | Core 7 240H | 96 GB DDR5 | 250 GB WD Blue SN570 NVMe | 1 TB Samsung 990 PRO NVMe (Ceph) | Workers |

### NAS

`galactus` is a 45Drives HL15 2.0 with 256 GB RAM, running TrueNAS Scale. It uses ZFS with two data pools: `uatu` for bulk storage and `makkari` for fast storage.

| Pool | Drives | Role |
|---|---|---|
| `uatu` (bulk) | 6 × 20 TB Seagate Exos X24 HDD | One RAIDZ2 vdev |
| | 2 × 1.92 TB Samsung PM9A3 NVMe | Metadata / SLOG |
| | 375 GB Intel Optane DC P4800X | L2ARC |
| `makkari` (fast) | 2 × 2 TB Samsung 870 EVO SATA SSD | Mirror |
| Boot | 2 × 1 TB Samsung 990 PRO NVMe | Mirror |

### Network and everything else

| Device | Use |
|---|---|
| UniFi Dream Machine Pro | Router and firewall, with UniFi zones separating the VLANs |
| USW Pro XG 10 PoE | 10 GbE switch |
| USW Pro 48 PoE | 1 GbE PoE switch |
| 2x U6 Long-Range | Wi-Fi |
| 3x JetKVM | Out-of-band access |
| SMLIGHT SLZB Ultima | Network Zigbee/Zwave/Matter coordinator |
| HDHomeRun Flex 4K | Over-the-air TV tuner |
| CyberPower OR1500PFCRT2U | 1500 VA rackmount UPS |

---

## 🛠️ Operating the Cluster

Tools are managed with [mise](https://mise.jdx.dev), and common jobs are [Task](https://taskfile.dev) commands. Run `task` to list them all.

| Command | What it does |
|---|---|
| `task reconcile` | Make Flux pull the latest changes now |
| `task talos:nodes` | Show every node and its state |
| `task talos:render` | Render and validate the machine configs |
| `task talos:apply-node NODE=<name>` | Apply config to one node |
| `task bootstrap:talos` | Install Talos and Kubernetes on fresh nodes |
| `task bootstrap:apps` | Install the core releases and hand over to Flux |

---

## 🙏 Thanks

Thank you to onedr0p, as this cluster started from the [onedr0p/cluster-template](https://github.com/onedr0p/cluster-template). Thanks to everyone in the [Home Operations](https://discord.gg/home-operations) community, and to [kubesearch.dev](https://kubesearch.dev) for making it easy to see how others do things.

A few of the repositories I borrow ideas from:

- [onedr0p/home-ops](https://github.com/onedr0p/home-ops)
- [drag0n141/home-ops](https://github.com/drag0n141/home-ops)
- [mchestr/home-cluster](https://github.com/mchestr/home-cluster)
- [blackjid/home-ops](https://github.com/blackjid/home-ops)
- [tholinka/home-ops](https://github.com/tholinka/home-ops)
- [mrdynamo/home-ops](https://github.com/mrdynamo/home-ops)
- [ewatkins/talos-cluster](https://github.com/ewatkins/talos-cluster)

---

## 📜 License

See [LICENSE](./LICENSE).
