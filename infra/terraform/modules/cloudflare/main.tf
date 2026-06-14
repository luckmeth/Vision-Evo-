variable "zone_id"    { type = string }
variable "app_target" { type = string }

# DNS Records
resource "cloudflare_record" "app" {
  zone_id = var.zone_id
  name    = "app"
  value   = var.app_target
  type    = "CNAME"
  proxied = true
}

resource "cloudflare_record" "api" {
  zone_id = var.zone_id
  name    = "api"
  value   = var.app_target
  type    = "CNAME"
  proxied = true
}

resource "cloudflare_record" "cdn" {
  zone_id = var.zone_id
  name    = "cdn"
  value   = "nexamind.b-cdn.net"
  type    = "CNAME"
  proxied = false
}

# Page Rules — cache SDK aggressively
resource "cloudflare_page_rule" "sdk_cache" {
  zone_id  = var.zone_id
  target   = "cdn.nexamind.io/sdk/*"
  priority = 1

  actions {
    cache_level       = "cache_everything"
    edge_cache_ttl    = 86400
    browser_cache_ttl = 3600
  }
}

# Rate limiting for API
resource "cloudflare_rate_limit" "api" {
  zone_id   = var.zone_id
  threshold = 1000
  period    = 60
  match {
    request {
      url_pattern = "api.nexamind.io/api/*"
      schemes     = ["HTTPS"]
      methods     = ["GET", "POST", "PUT", "DELETE", "PATCH"]
    }
  }
  action {
    mode    = "simulate"
    timeout = 60
  }
  disabled = false
}

# WAF — OWASP ruleset
resource "cloudflare_ruleset" "waf" {
  zone_id     = var.zone_id
  name        = "nexamind-waf"
  description = "NexaMind WAF rules"
  kind        = "zone"
  phase       = "http_request_firewall_managed"

  rules {
    action = "execute"
    action_parameters {
      id = "efb7b8c949ac4650a09736fc376e9aee"  # OWASP Core Ruleset
    }
    expression  = "true"
    description = "OWASP Core"
    enabled     = true
  }
}

output "app_record"  { value = cloudflare_record.app.hostname }
output "api_record"  { value = cloudflare_record.api.hostname }
