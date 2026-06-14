<?php
/**
 * Plugin Name: NexaMind — Autonomous Website Intelligence
 * Plugin URI: https://nexamind.io
 * Description: Connect your WordPress site to NexaMind. Tracks behavior, runs AI analysis, and autonomously improves your website's UX, performance, and SEO.
 * Version: 1.0.0
 * Author: NexaMind
 * Author URI: https://nexamind.io
 * License: GPL v2 or later
 * Text Domain: nexamind
 */

if (!defined('ABSPATH')) exit;

define('NEXAMIND_VERSION', '1.0.0');
define('NEXAMIND_CDN', 'https://cdn.nexamind.io/sdk/v1.js');
define('NEXAMIND_OPTION_KEY', 'nexamind_settings');

// ── Activation / Deactivation ─────────────────────────────────────────────────

register_activation_hook(__FILE__, 'nexamind_activate');
register_deactivation_hook(__FILE__, 'nexamind_deactivate');

function nexamind_activate() {
    add_option(NEXAMIND_OPTION_KEY, [
        'sdk_key'      => '',
        'mode'         => 'observer',
        'session_replay' => false,
        'privacy_mode'  => false,
        'exclude_admins' => true,
        'exclude_paths'  => ['/wp-admin', '/wp-login.php'],
    ]);
}

function nexamind_deactivate() {
    // Keep settings on deactivation — only remove on uninstall
}

// ── SDK Injection ─────────────────────────────────────────────────────────────

add_action('wp_head', 'nexamind_inject_sdk', 1);

function nexamind_inject_sdk() {
    $settings = get_option(NEXAMIND_OPTION_KEY, []);
    $sdk_key  = sanitize_text_field($settings['sdk_key'] ?? '');

    if (empty($sdk_key)) return;

    // Don't track admins if setting enabled
    if (!empty($settings['exclude_admins']) && current_user_can('administrator')) return;

    // Don't track excluded paths
    $excluded = $settings['exclude_paths'] ?? [];
    $current  = $_SERVER['REQUEST_URI'] ?? '';
    foreach ($excluded as $path) {
        if (strpos($current, $path) !== false) return;
    }

    $mode           = esc_js($settings['mode'] ?? 'observer');
    $session_replay = !empty($settings['session_replay']) ? 'true' : 'false';
    $privacy_mode   = !empty($settings['privacy_mode']) ? 'true' : 'false';

    echo '<script>
window.NexaMindConfig = {
  sdkKey: "' . esc_js($sdk_key) . '",
  mode: "' . $mode . '",
  sessionReplay: ' . $session_replay . ',
  privacyMode: ' . $privacy_mode . ',
  platform: "wordpress",
  wpVersion: "' . esc_js(get_bloginfo('version')) . '"
};
</script>
<script src="' . esc_url(NEXAMIND_CDN) . '" data-key="' . esc_attr($sdk_key) . '" async defer></script>' . "\n";
}

// ── Admin Settings Page ───────────────────────────────────────────────────────

add_action('admin_menu', 'nexamind_admin_menu');

function nexamind_admin_menu() {
    add_options_page(
        'NexaMind Settings',
        'NexaMind',
        'manage_options',
        'nexamind',
        'nexamind_settings_page'
    );
}

add_action('admin_init', 'nexamind_register_settings');

function nexamind_register_settings() {
    register_setting('nexamind_options', NEXAMIND_OPTION_KEY, [
        'sanitize_callback' => 'nexamind_sanitize_settings',
    ]);
}

function nexamind_sanitize_settings($input) {
    return [
        'sdk_key'        => sanitize_text_field($input['sdk_key'] ?? ''),
        'mode'           => in_array($input['mode'] ?? '', ['observer', 'assisted', 'autonomous'])
                            ? $input['mode'] : 'observer',
        'session_replay' => !empty($input['session_replay']),
        'privacy_mode'   => !empty($input['privacy_mode']),
        'exclude_admins' => !empty($input['exclude_admins']),
        'exclude_paths'  => array_map('sanitize_text_field',
                            explode("\n", $input['exclude_paths'] ?? '')),
    ];
}

function nexamind_settings_page() {
    if (!current_user_can('manage_options')) return;

    $settings = get_option(NEXAMIND_OPTION_KEY, []);
    $sdk_key  = $settings['sdk_key'] ?? '';
    $status   = !empty($sdk_key) ? 'connected' : 'disconnected';
    ?>
    <div class="wrap">
        <h1>
            <img src="https://cdn.nexamind.io/assets/logo-sm.png" height="20" style="vertical-align:middle;margin-right:8px;" alt="">
            NexaMind Settings
        </h1>

        <?php if ($status === 'connected'): ?>
        <div class="notice notice-success inline">
            <p>✅ SDK connected — events are being tracked.</p>
        </div>
        <?php else: ?>
        <div class="notice notice-warning inline">
            <p>⚠️ Enter your SDK key to start tracking.</p>
        </div>
        <?php endif; ?>

        <form method="post" action="options.php">
            <?php settings_fields('nexamind_options'); ?>
            <table class="form-table">
                <tr>
                    <th><label for="sdk_key">SDK Key</label></th>
                    <td>
                        <input type="text" id="sdk_key" name="<?= NEXAMIND_OPTION_KEY ?>[sdk_key]"
                               value="<?= esc_attr($sdk_key) ?>" class="regular-text"
                               placeholder="nm_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" />
                        <p class="description">
                            Get your SDK key from your
                            <a href="https://app.nexamind.io/settings" target="_blank">NexaMind dashboard</a>.
                        </p>
                    </td>
                </tr>
                <tr>
                    <th><label for="mode">Operation Mode</label></th>
                    <td>
                        <select id="mode" name="<?= NEXAMIND_OPTION_KEY ?>[mode]">
                            <option value="observer" <?= selected($settings['mode'] ?? 'observer', 'observer', false) ?>>
                                Observer — watch and report only
                            </option>
                            <option value="assisted" <?= selected($settings['mode'] ?? '', 'assisted', false) ?>>
                                Assisted — recommend changes for your approval
                            </option>
                            <option value="autonomous" <?= selected($settings['mode'] ?? '', 'autonomous', false) ?>>
                                Autonomous — apply safe changes automatically
                            </option>
                        </select>
                    </td>
                </tr>
                <tr>
                    <th>Session Replay</th>
                    <td>
                        <label>
                            <input type="checkbox" name="<?= NEXAMIND_OPTION_KEY ?>[session_replay]"
                                   value="1" <?= checked(!empty($settings['session_replay'])) ?> />
                            Record session replays (respects privacy mode)
                        </label>
                    </td>
                </tr>
                <tr>
                    <th>Privacy Mode</th>
                    <td>
                        <label>
                            <input type="checkbox" name="<?= NEXAMIND_OPTION_KEY ?>[privacy_mode]"
                                   value="1" <?= checked(!empty($settings['privacy_mode'])) ?> />
                            Mask all text content in recordings (recommended for GDPR compliance)
                        </label>
                    </td>
                </tr>
                <tr>
                    <th>Exclude Admins</th>
                    <td>
                        <label>
                            <input type="checkbox" name="<?= NEXAMIND_OPTION_KEY ?>[exclude_admins]"
                                   value="1" <?= checked(!empty($settings['exclude_admins'])) ?> />
                            Don't track logged-in administrators
                        </label>
                    </td>
                </tr>
            </table>
            <?php submit_button('Save Settings'); ?>
        </form>

        <hr>
        <h2>Quick Install (Alternative)</h2>
        <p>If you prefer, add this to your theme's <code>header.php</code> before <code>&lt;/head&gt;</code>:</p>
        <code style="display:block;padding:12px;background:#f0f0f1;border-radius:4px;">
            &lt;script src="https://cdn.nexamind.io/sdk/v1.js" data-key="<?= esc_attr($sdk_key ?: 'YOUR_SDK_KEY') ?>" async&gt;&lt;/script&gt;
        </code>
    </div>
    <?php
}

// ── WooCommerce Integration ───────────────────────────────────────────────────

add_action('woocommerce_thankyou', 'nexamind_track_woo_purchase', 10, 1);

function nexamind_track_woo_purchase($order_id) {
    if (!function_exists('wc_get_order')) return;
    $order = wc_get_order($order_id);
    if (!$order) return;

    $total = $order->get_total();
    echo '<script>
if (window.nexamind) {
    window.nexamind.track({
        type: "purchase",
        properties: {
            orderId: "' . esc_js($order_id) . '",
            revenue: ' . floatval($total) . ',
            currency: "' . esc_js(get_woocommerce_currency()) . '"
        }
    });
}
</script>';
}
