// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Virox API, two internet lines (BUILD-PLAN B9, docs/dualwan-spec.md section 8). Admin only.
// Error codes, not sentences: every client translates them.
//
//   virox.lines  status                                   both lines: on/off, up/down, use,
//                                                         package, forecast; assignments
//                enable {on}                              second line on (port -> wan2) / off
//                set_line {id, name, colour, package_mb, renew_day, warn, up_kbit, down_kbit}
//                renewed {id}                             package renewed early (new cycle)
//                calibrate {id, remaining_mb}             remaining at the ISP
//                set_default {line}                       the line of devices nobody assigned (spec 4.4)
//                set_game_line {line}                     the line of games and calls for everyone
//                                                         (0 = off: each device's own line)
//                assign {target, line}                    own line of a device / person (0 = default)
//                both {target, minutes}                   both lines (target "all" = everyone)
//                borrow {target, minutes, mb}             the other line, limited, ends by itself
//                end {target}                             end both / borrowing of a target
//                speedtest {id}                           download speed of one line (X3)
//                reconnect {id}                           the line down and up again (no router restart)
//                set_shape_down {id, on}                  hold the download just under the line too
//                modem_login {id, user, password}         the modem's own login, kept to read its line
//                modem_forget {id}                        remove it
//                modem_read {id}                          read the modem now (about 5 s)
//                modem_restart {id}                       restart the modem (back in 3-5 minutes)
//                set_access {id, proto, username, password}
//                                                         how the line connects: dhcp (the modem is
//                                                         the router) or pppoe (the router dials
//                                                         itself, the modem in bridge mode); an
//                                                         empty password keeps the one set before
//                modem_open {id}                          the line's modem page for 30 minutes:
//                                                         { port } on this router, or { url } direct

'use strict';

import { readfile, writefile, popen, unlink, chmod, access } from 'fs';
import { cursor } from 'uci';

const CMD = '/usr/libexec/homenet/lines';
const DATA = '/etc/homenet/data', RUN = '/tmp/homenet/lines';

function shq(s) { return "'" + replace(`${s ?? ''}`, "'", "'\\''") + "'"; }
// the line of each MAC (lines plan, about 0.2 s): kept 10 s, dropped by every change made here
let plan_v = null, plan_t = 0;
function run(...args) {
	plan_t = 0;
	const fd = popen(join(' ', [ CMD, ...map(args, shq) ]) + ' >/dev/null 2>&1; echo $?');
	if (!fd) return false;
	const rc = trim(fd.read('all') ?? '');
	fd.close();
	return rc == '0';
}
function tsv(path) {
	return map(filter(split(readfile(path) ?? '', '\n'), l => l != ''), l => split(l, '\t'));
}
function ok(r) { return r ? { result: true } : { result: false, error: 'failed' }; }
function valid_target(t, all) { return (all && t == 'all') || match(t ?? '', /^[dp][0-9]+$/); }
// the cycle before the one that started on cs (YYYY-MM-DD): it started on the last renewal day
// before cs (a day past the end of a short month = its last day) and ended the day before cs.
// used: bytes of the day records in it; complete: the records reach back to its start
function dim(y, m) { return m == 2 ? (((y % 4 == 0 && y % 100 != 0) || y % 400 == 0) ? 29 : 28) : ((m == 4 || m == 6 || m == 9 || m == 11) ? 30 : 31); }
function prev_cycle(days, id, cs, rd) {
	const p = match(cs ?? '', /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/);
	if (!p) return null;
	let y = +p[1], m = +p[2], d = +p[3];
	// the day before cs, then the last renewal day on or before it
	d--; if (d < 1) { m--; if (m < 1) { m = 12; y--; } d = dim(y, m); }
	const end = sprintf('%04d-%02d-%02d', y, m, d);
	let e = rd > dim(y, m) ? dim(y, m) : rd;
	if (d < e) { m--; if (m < 1) { m = 12; y--; } e = rd > dim(y, m) ? dim(y, m) : rd; }
	const start = sprintf('%04d-%02d-%02d', y, m, e);
	let used = 0, first = null;
	for (let r in days) {
		if (r[1] != `${id}`) continue;
		if (first == null || r[0] < first) first = r[0];
		if (r[0] >= start && r[0] <= end) used += +r[2];
	}
	return { start: start, end: end, used_mb: int(used / 1048576), complete: first != null && first <= start, from: first };
}
function valid_line(id) { return id == 1 || id == 2 || id == '1' || id == '2'; }
// a line is shaped when its device has the cake qdisc (lines ln_shaper): only then do games and
// calls go first; one line is shaped after "Measure and adjust" (2026-11-21: the page said
// "always on" also when it was not)
function shaped(iface) {
	const fd = popen(`d=$(ubus call network.interface.${shq(iface)} status 2>/dev/null | jsonfilter -e @.l3_device); [ -n "$d" ] && tc qdisc show dev "$d" root 2>/dev/null | grep -c cake`);
	const n = +trim(fd?.read('all') ?? '0'); fd?.close();
	return n > 0;
}

// the reading of a line's modem (homenet/modem): the telephone line as the modem sees it
const MODEM = '/usr/libexec/homenet/modem';
function modem_info(id) {
	const fd = popen(`${MODEM} show ${+id} 2>/dev/null`);
	const kv = {};
	for (let l in split(fd?.read('all') ?? '', '\n')) {
		const i = index(l, ' ');
		if (i > 0) kv[substr(l, 0, i)] = substr(l, i + 1);
	}
	fd?.close();
	const num = k => kv[k] != null && match(kv[k], /^-?[0-9]+$/) ? +kv[k] : null;
	const tenth = k => num(k) != null ? num(k) / 10.0 : null;
	return {
		login: kv.login == '1', state: kv.state ?? 'none', time: num('time'),
		status: kv.Status ?? null, mode: kv.Module_type ?? null, profile: kv.CurrentProfile ?? null,
		down_kbit: num('Downstream_current_rate'), up_kbit: num('Upstream_current_rate'),
		down_max_kbit: num('Downstream_max_rate'), up_max_kbit: num('Upstream_max_rate'),
		snr_down: tenth('Downstream_noise_margin'), snr_up: tenth('Upstream_noise_margin'),
		attn_down: tenth('Downstream_attenuation'), attn_up: tenth('Upstream_attenuation'),
		crc_down: num('DownCrc_errors'), crc_up: num('UpCrc_errors'), fec: num('Fec_errors'),
		retrains: num('Link_retrain'), up_seconds: num('Showtime_start')
	};
}

const lines = {
	status: {
		call: function() {
			const c = cursor();
			const health = {};
			for (let l in split(readfile(`${RUN}/health`) ?? '', '\n')) {
				const f = split(l, ' ');
				if (length(f) == 2) health[f[0]] = f[1];
			}
			// the upload the line follows now (lines ln_autoup), per line
			const upnow = {};
			for (let l in split(readfile(`${RUN}/up-now`) ?? '', '\n')) {
				const f = split(l, ' ');
				if (length(f) >= 2) upnow[f[0]] = +f[1];
			}
			const usage = {};
			for (let f in tsv(`${RUN}/usage.tsv`) ?? []) usage[f[0]] = { cycle_start: f[1], used: +f[2] };
			const days = tsv(`${RUN}/days.tsv`);
			const lt = localtime();
			const today = sprintf('%04d-%02d-%02d', lt.year, lt.mon, lt.mday);
			const out = [];
			for (let id in [ 1, 2 ]) {
				const s = c.get_all('lines', `line${id}`) ?? {};
				const pkg = (+(s.package_mb ?? 0)) * 1048576;
				const used = usage[`${id}`]?.used ?? 0;
				// forecast (X2): average of the last 7 full days
				const past = filter(days, d => d[1] == `${id}` && d[0] != today);
				const last7 = slice(past, -7);
				let per_day = 0;
				for (let d in last7) per_day += +d[2];
				per_day = length(last7) ? per_day / length(last7) : 0;
				out[id - 1] = {
					id: id, iface: s.iface, name: s.name ?? '', colour: s.colour ?? '',
					up: (health[`${id}`] ?? 'up') == 'up',
					package_mb: +(s.package_mb ?? 0), renew_day: +(s.renew_day ?? 1), warn: +(s.warn ?? 80),
					up_kbit: +(s.up_kbit ?? 30000), down_kbit: +(s.down_kbit ?? 30000),
					up_now_kbit: upnow[`${id}`] ?? null, auto_up: s.auto_up != '0', shape_down: s.shape_down == '1',
					modem: modem_info(id),
					// how the line connects (owner 2026-12-01): the password is never sent back
					access: (() => {
						const ifc = s.iface ?? (id == 1 ? 'wan' : 'wan2');
						const pr = c.get('network', ifc, 'proto') ?? 'dhcp';
						return { proto: pr, username: pr == 'pppoe' ? (c.get('network', ifc, 'username') ?? '') : '',
							modem_ip: s.modem_ip ?? null };
					})(),
					// the line is shaped now (cake on its device): games and calls go first
					shaping: shaped(s.iface ?? (id == 1 ? 'wan' : 'wan2')),
					// a measured speed ("Measure and adjust"), not the 30 Mbit default, and when
					measured: s.measured == '1', measured_at: +(s.measured_at ?? 0) || null,
					used_mb: int(used / 1048576), cycle_start: usage[`${id}`]?.cycle_start,
					today_mb: int((+(filter(days, d => d[1] == `${id}` && d[0] == today)[0]?.[2] ?? 0)) / 1048576),
					used_up: pkg > 0 && used >= pkg,
					days_left: (pkg > 0 && per_day > 0) ? int((pkg > used ? pkg - used : 0) / per_day) : null,
					// the cycle before this one, from the day records (owner 2026-12-01)
					prev: prev_cycle(days, id, usage[`${id}`]?.cycle_start ?? today, +(s.renew_day ?? 1))
				};
			}
			const now = time();
			const assigns = map(filter(tsv(`${DATA}/lines-assign.tsv`), a => a[1] == 'line' || +a[3] == 0 || +a[3] > now), a => ({
				target: a[0], kind: a[1], line: a[1] == 'line' ? +a[2] : null,
				minutes_left: +a[3] ? int((+a[3] - now) / 60) : null,
				mb_limit: +a[4] ? int(+a[4] / 1048576) : null
			}));
			// the line each MAC uses now (owner 2026-11-23: "show me which line each device is on"):
			// the same plan the routing is built from (lines plan: own line, person, default, both,
			// borrowing, a line that is down or used up), mac -> l1 | l2 | both | stop
			const enabled = c.get('lines', 'main', 'enabled') == '1';
			let plan = {};
			if (enabled && plan_v && time() - plan_t < 10) plan = plan_v;
			else if (enabled) {
				const fd = popen('/usr/libexec/homenet/lines plan 2>/dev/null');
				if (fd) {
					for (let l in split(fd.read('all') ?? '', '\n')) {
						const p = split(l, '\t');
						if (length(p) == 2 && match(lc(p[0]), /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/) && match(p[1], /^(l1|l2|both|stop)$/))
							plan[lc(p[0])] = p[1];
					}
					fd.close();
				}
				plan_v = plan; plan_t = time();
			}
			return {
				enabled: enabled,
				default_line: +(c.get('lines', 'main', 'default_line') ?? 1),
				game_line: +(c.get('lines', 'main', 'game_line') ?? 0),
				lines: out, assignments: assigns, plan: plan
			};
		}
	},

	enable: {
		args: { on: false },
		call: function(req) { return ok(run(req.args.on ? 'enable' : 'disable')); }
	},

	set_line: {
		// the numbers are numbers (the page sends numbers; ubus refuses another type with
		// "Invalid argument" before the method runs); one left out is not changed
		args: { id: 0, name: '', colour: '', package_mb: 0, renew_day: 0, warn: 0, up_kbit: 0, down_kbit: 0 },
		call: function(req) {
			const a = req.args;
			if (!valid_line(a.id)) return { result: false, error: 'invalid_line' };
			const c = cursor(), s = `line${a.id}`;
			const old_day = c.get('lines', s, 'renew_day') ?? '1';
			if (a.name != null && a.name != '') {
				if (length(a.name) > 32 || match(a.name, /[\t\n]/)) return { result: false, error: 'invalid_name' };
				c.set('lines', s, 'name', a.name);
			}
			if (a.colour) {
				if (!match(a.colour, /^#[0-9a-fA-F]{6}$/)) return { result: false, error: 'invalid_colour' };
				c.set('lines', s, 'colour', a.colour);
			}
			for (let k in [ [ 'package_mb', 0, 10485760 ], [ 'renew_day', 1, 31 ], [ 'warn', 50, 99 ], [ 'up_kbit', 256, 10000000 ], [ 'down_kbit', 1000, 10000000 ] ]) {
				const v = a[k[0]];
				if (v == null) continue;
				if (!match(`${v}`, /^[0-9]+$/) || +v < k[1] || +v > k[2]) return { result: false, error: `invalid_${k[0]}` };
				c.set('lines', s, k[0], `${+v}`);
			}
			c.commit('lines');
			// a new renewal day: the cycle starts at its last occurrence, its usage summed again
			// from the day records (owner 2026-12-01: "the renewal day can change at any time")
			if (a.renew_day != null && `${+a.renew_day}` != old_day) run('recycle', `${a.id}`);
			return ok(run('apply'));
		}
	},

	renewed: {
		args: { id: 0 },
		call: function(req) { return valid_line(req.args.id) ? ok(run('renewed', `${req.args.id}`)) : { result: false, error: 'invalid_line' }; }
	},

	calibrate: {
		args: { id: 0, remaining_mb: 0 },
		call: function(req) {
			if (!valid_line(req.args.id)) return { result: false, error: 'invalid_line' };
			const r = +req.args.remaining_mb;
			if (!(r >= 0)) return { result: false, error: 'invalid_remaining' };
			if (!+cursor().get('lines', `line${req.args.id}`, 'package_mb')) return { result: false, error: 'no_package' };
			return ok(run('calibrate', `${req.args.id}`, `${int(r)}`));
		}
	},

	assign: {
		args: { target: '', line: 0 },
		call: function(req) {
			if (!valid_target(req.args.target, false)) return { result: false, error: 'invalid_target' };
			const l = +req.args.line;
			if (!(l == 0 || l == 1 || l == 2)) return { result: false, error: 'invalid_line' };
			return ok(run('assign', req.args.target, 'line', `${l}`, '0', '0'));
		}
	},

	// the line of devices nobody assigned yet, new devices included (spec 4.4)
	set_default: {
		args: { line: 0 },
		call: function(req) {
			const l = +req.args.line;
			if (!(l == 1 || l == 2)) return { result: false, error: 'invalid_line' };
			const c = cursor();
			c.set('lines', 'main', 'default_line', `${l}`);
			c.commit('lines');
			return ok(run('apply'));
		}
	},

	// the download held just under the line speed (lines ln_shaper, shape_down): a full download
	// otherwise fills the queue at the provider and the ping of games jumps (owner 2026-12-01: 600 ms)
	set_shape_down: {
		args: { id: 0, on: false },
		call: function(req) {
			const id = +req.args.id;
			if (!(id == 1 || id == 2)) return { result: false, error: 'invalid_line' };
			const c = cursor();
			c.set('lines', `line${id}`, 'shape_down', req.args.on ? '1' : '0');
			c.commit('lines');
			return ok(run('apply'));
		}
	},

	set_game_line: {
		args: { line: 0 },
		call: function(req) {
			const l = +req.args.line;
			if (!(l == 0 || l == 1 || l == 2)) return { result: false, error: 'invalid_line' };
			const c = cursor();
			c.set('lines', 'main', 'game_line', `${l}`);
			c.commit('lines');
			return ok(run('apply'));
		}
	},

	both: {
		args: { target: '', minutes: 0 },
		call: function(req) {
			if (!valid_target(req.args.target, true)) return { result: false, error: 'invalid_target' };
			const m = +req.args.minutes;
			if (!(m >= 0 && m <= 43200)) return { result: false, error: 'invalid_minutes' };
			return ok(run('assign', req.args.target, 'both', '-', `${int(m)}`, '0'));
		}
	},

	borrow: {
		args: { target: '', minutes: 0, mb: 0 },
		call: function(req) {
			if (!valid_target(req.args.target, false)) return { result: false, error: 'invalid_target' };
			const m = +req.args.minutes, mb = +req.args.mb;
			if (!(m >= 0 && m <= 43200) || !(mb >= 0 && mb <= 10485760)) return { result: false, error: 'invalid_limit' };
			// R3: borrowing is always limited, by time or by volume
			if (!m && !mb) return { result: false, error: 'limit_required' };
			return ok(run('assign', req.args.target, 'borrow', '-', `${int(m)}`, `${int(mb)}`));
		}
	},

	speedtest: {
		args: { id: 0 },
		call: function(req) {
			if (!valid_line(req.args.id)) return { result: false, error: 'invalid_line' };
			const fd = popen(`${CMD} speedtest ${+req.args.id} 2>/dev/null`);
			const out = trim(fd?.read('all') ?? ''); fd?.close();
			const m = match(out, /^OK ([0-9]+)$/);
			if (m) return { result: true, down_kbit: +m[1] };
			const e = match(out, /^ERR ([a-z_]+)/);
			return { result: false, error: e ? e[1] : 'failed' };
		}
	},

	// P5 "adjust ping automatically": measure download and upload, then shape at about 90 % (one
	// line works too). About 20 s, so it runs in the background: tune starts it, tune_state tells
	tune: {
		args: { id: 0 },
		call: function(req) {
			if (!valid_line(req.args.id)) return { result: false, error: 'invalid_line' };
			const fd = popen(`${CMD} tune ${+req.args.id} 2>/dev/null`);
			const out = trim(fd?.read('all') ?? ''); fd?.close();
			if (out == 'OK started') return { result: true, state: 'running' };
			const e = match(out, /^ERR ([a-z_]+)/);
			return { result: false, error: e ? e[1] : 'failed' };
		}
	},
	tune_state: {
		args: { id: 0 },
		call: function(req) {
			if (!valid_line(req.args.id)) return { result: false, error: 'invalid_line' };
			const fd = popen(`${CMD} tune-state ${+req.args.id} 2>/dev/null`);
			const out = trim(fd?.read('all') ?? ''); fd?.close();
			if (out == 'RUN') return { state: 'running' };
			const m = match(out, /^OK ([0-9]+) ([0-9]+)$/);
			if (m) return { state: 'done', down_kbit: +m[1], up_kbit: +m[2] };
			const e = match(out, /^ERR ([a-z_]+)/);
			return { state: e && e[1] == 'none' ? 'none' : 'failed', error: e ? e[1] : 'failed' };
		}
	},

	// the settings page of the line's modem (owner 2026-11-29: the ISP modems speak only TLS 1.0,
	// which browsers refuse); the page opens http://<this router>:<port>/ or the url
	// the modem's own login (owner 2026-11-29): written by the router only, never sent back
	modem_login: {
		args: { id: 0, user: '', password: '' },
		call: function(req) {
			const a = req.args;
			if (!valid_line(a.id)) return { result: false, error: 'invalid_line' };
			const u = `${a.user ?? ''}`, p = `${a.password ?? ''}`;
			if (!length(u) || length(u) > 64 || length(p) > 128 || match(u + p, /[\t\n\r]/)) return { result: false, error: 'invalid_login' };
			const f = `/etc/homenet/data/modem-${+a.id}.login`;
			writefile(f, ''); chmod(f, 0600); writefile(f, `${u}\t${p}\n`);
			unlink(`${RUN}/modem-${+a.id}.state`);
			const fd = popen(`${MODEM} read ${+a.id} 2>/dev/null`);
			const out = trim(fd?.read('all') ?? ''); fd?.close();
			if (out == 'OK') return { result: true, modem: modem_info(a.id) };
			const e = match(out, /^ERR ([a-z_]+)/);
			return { result: false, error: e ? `modem_${e[1]}` : 'failed' };
		}
	},
	set_access: {
		args: { id: 0, proto: '', username: '', password: '' },
		call: function(req) {
			const a = req.args;
			if (!valid_line(a.id)) return { result: false, error: 'invalid_line' };
			if (!(a.proto in [ 'dhcp', 'pppoe' ])) return { result: false, error: 'invalid_proto' };
			const id = +a.id, c = cursor();
			const ifc = c.get('lines', `line${id}`, 'iface') ?? (id == 1 ? 'wan' : 'wan2');
			if (id == 2 && c.get('lines', 'main', 'enabled') != '1') return { result: false, error: 'not_enabled' };
			if (!c.get('network', ifc)) return { result: false, error: 'no_line' };
			// the modem's address while it is still the router: kept for the bridge mode after
			const fd = popen(`${CMD} modem-ip ${id} 2>/dev/null`); fd?.read('all'); fd?.close();
			const f = `${DATA}/line-${id}.ppp`;
			if (a.proto == 'pppoe') {
				const u = trim(`${a.username ?? ''}`);
				let p = `${a.password ?? ''}`;
				if (p == '') p = c.get('network', ifc, 'password') ?? '';
				if (!length(u) || length(u) > 128 || length(p) > 128 || match(u + p, /[\t\n\r'\\]/)) return { result: false, error: 'invalid_login' };
				if (!length(p)) return { result: false, error: 'invalid_login' };
				c.set('network', ifc, 'proto', 'pppoe');
				c.set('network', ifc, 'username', u);
				c.set('network', ifc, 'password', p);
				c.set('network', ifc, 'ipv6', 'auto');
				writefile(f, ''); chmod(f, 0600); writefile(f, `pppoe\t${u}\t${p}\n`);
			} else {
				c.set('network', ifc, 'proto', 'dhcp');
				for (let k in [ 'username', 'password', 'ipv6' ]) c.delete('network', ifc, k);
				if (access(f)) unlink(f);
			}
			// the DHCPv6 interface on the same port (OpenWrt's wan6): with PPPoE the IPv6 comes inside
			// the PPPoE link (ipv6 auto), and a bridged modem answers wan6's DNS questions with REFUSED
			// (2026-12-01, VR300 on line 1: fe80::200:ff:fe00:0 was a DNS server of the house)
			const dev = c.get('network', ifc, 'device');
			c.foreach('network', 'interface', (s) => {
				if (s['.name'] == ifc || s.proto != 'dhcpv6' || !dev || s.device != dev) return;
				if (a.proto == 'pppoe') c.set('network', s['.name'], 'disabled', '1');
				else c.delete('network', s['.name'], 'disabled');
			});
			c.commit('network');
			plan_t = 0;
			const fd2 = popen(`${CMD} access-apply ${id} 2>/dev/null`);
			const out = trim(fd2?.read('all') ?? ''); fd2?.close();
			return out == 'OK' ? { result: true } : { result: false, error: 'failed' };
		}
	},

	modem_forget: {
		args: { id: 0 },
		call: function(req) {
			if (!valid_line(req.args.id)) return { result: false, error: 'invalid_line' };
			const fd = popen(`${MODEM} forget ${+req.args.id} 2>/dev/null`); fd?.read('all'); fd?.close();
			return { result: true };
		}
	},
	modem_read: {
		args: { id: 0 },
		call: function(req) {
			if (!valid_line(req.args.id)) return { result: false, error: 'invalid_line' };
			const fd = popen(`${MODEM} read ${+req.args.id} 2>/dev/null`);
			const out = trim(fd?.read('all') ?? ''); fd?.close();
			if (out == 'OK') return { result: true, modem: modem_info(req.args.id) };
			const e = match(out, /^ERR ([a-z_]+)/);
			return { result: false, error: e ? `modem_${e[1]}` : 'failed' };
		}
	},

	modem_restart: {
		args: { id: 0 },
		call: function(req) {
			if (!valid_line(req.args.id)) return { result: false, error: 'invalid_line' };
			const fd = popen(`${MODEM} restart ${+req.args.id} 2>/dev/null`);
			const out = trim(fd?.read('all') ?? ''); fd?.close();
			if (out == 'OK') return { result: true };
			const e = match(out, /^ERR ([a-z_]+)/);
			return { result: false, error: e ? `modem_${e[1]}` : 'failed' };
		}
	},

	reconnect: {
		args: { id: 0 },
		call: function(req) {
			if (!valid_line(req.args.id)) return { result: false, error: 'invalid_line' };
			const fd = popen(`${CMD} reconnect ${+req.args.id} 2>/dev/null`);
			const out = trim(fd?.read('all') ?? ''); fd?.close();
			if (out == 'OK started') return { result: true };
			const e = match(out, /^ERR ([a-z_]+)/);
			return { result: false, error: e ? e[1] : 'failed' };
		}
	},

	modem_open: {
		args: { id: 0 },
		call: function(req) {
			if (!valid_line(req.args.id)) return { result: false, error: 'invalid_line' };
			const fd = popen(`${CMD} modem-open ${+req.args.id} 2>/dev/null`);
			const out = trim(fd?.read('all') ?? ''); fd?.close();
			let m = match(out, /^OK port ([0-9]+)$/);
			if (m) return { result: true, port: +m[1], minutes: 30 };
			m = match(out, /^OK direct (http:\/\/[0-9.]+\/)$/);
			if (m) return { result: true, url: m[1] };
			const e = match(out, /^ERR ([a-z_]+)/);
			return { result: false, error: e ? e[1] : 'failed' };
		}
	},

	end: {
		args: { target: '' },
		call: function(req) {
			if (!valid_target(req.args.target, true)) return { result: false, error: 'invalid_target' };
			return ok(run('assign', req.args.target, 'off', '-', '0', '0'));
		}
	}
};

return { 'virox.lines': lines };
