// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Usage (BUILD-PLAN B7, B7.3e item 5c, 10a), in the layout of the "البيت" pages of the owner's
// main router (owner, 2026-11-19): the number tiles of this billing cycle, the cycle day by day
// as columns, who used what as bars with their share, then the package with the "remaining at
// the provider" calibration. Numbers come from virox.homenet usage / devices and are written by
// virox.fmt (Arabic units, Western digits, each value isolated); GB = 1024 MB.
'use strict';
'require view';
'require homenet.ui as hn';
'require virox.fmt as fmt';

return view.extend({
	load() {
		return Promise.all([ hn.api.usage(), hn.api.devices(), hn.api.people().catch(() => ({ people: [] })), hn.api.lines().catch(() => null) ]).catch(() => null);
	},

	packageCard(us) {
		const rem = E('input', { 'id': 'vx-u-rem', 'type': 'number', 'lang': 'en', 'inputmode': 'decimal', 'min': '0', 'step': '0.01', 'dir': 'ltr' });
		const body = [];
		if (us.package_mb) {
			const pct = Math.min(100, us.percent || 0);
			body.push(
				E('p', { 'class': 'vx-big' }, [ fmt.leftOf(us.remaining, us.package_mb * fmt.MB) ]),
				E('div', { 'class': 'vx-meter', 'role': 'progressbar', 'aria-label': _('Package used'), 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) }, [
					E('div', { 'class': 'vx-meter-fill' + (pct >= 100 ? ' full' : (pct >= us.package_warn ? ' warn' : '')), 'style': 'inline-size:%d%%'.format(pct) }) ]),
				E('p', {}, [ fmt.usedOf(us.used, us.package_mb * fmt.MB) ]));
		}
		else
			body.push(E('p', { 'class': 'vx-big' }, [ fmt.sentence(_('Used since the last renewal: %s'), [ fmt.bytes(us.used) ]) ]));
		body.push(E('p', { 'class': 'vx-hint' }, [ fmt.sentence(_('Package cycle from %s to %s'), [ fmt.date(us.cycle.start), fmt.date(us.cycle.next) ]) ]));
		if (us.calibration)
			body.push(
				E('p', { 'class': 'vx-hint' }, [ fmt.sentence(_('Counted by the router itself: %s'), [ fmt.bytes(us.router_used) ]) ]),
				E('p', { 'class': 'vx-hint' }, [ _('corrected with the provider figure') ]));
		if (us.package_mb)
			body.push(E('details', {}, [
				E('summary', {}, [ _('The provider shows a different amount left?') ]),
				E('p', { 'class': 'vx-hint' }, [ _('Type what the provider (its app, website or SMS) shows as remaining now. The package then continues from that figure until the next renewal.') ]),
				hn.field('vx-u-rem', _('Remaining at the provider (GB)'), rem),
				E('button', { 'class': 'btn cbi-button-positive', 'click': () => hn.act(hn.api.packageCalibrate(hn.mbFromGb(rem.value)), _('Saved.')).then(r => r && r.result !== false && hn.refresh()) }, [ _('Save') ])
			]));
		return hn.card(_('Package'), body);
	},

	// two lines (sitemap-proposed.md, owner 2026-11-29): the package of each line, and its correction
	// with the company figure, here only (the Internet page keeps the line's settings)
	// who used one line in its cycle (owner 2026-12-02: "how much one person used in one cycle"): the
	// per-line day records (usage-lines.tsv through usage_range) from the line's renewal day to today,
	// by person, and the devices of nobody one by one. A correction with the company figure is not
	// split by person, so the list can add up to less than the line's total.
	lineWho(l, dv, pp) {
		const box = E('div', { 'class': 'vx-line-who' }, [ E('p', { 'class': 'vx-hint' }, [ _('Checking…') ]) ]);
		const d0 = new Date(), today = '%04d-%02d-%02d'.format(d0.getFullYear(), d0.getMonth() + 1, d0.getDate());
		const devs = (dv && dv.devices) || [], people = (pp && pp.people) || [];
		hn.api.usageRange('', l.cycle_start, today).then(r => {
			if (!r || r.result === false) return box.replaceChildren(E('p', { 'class': 'vx-hint' }, [ _('The list could not be read.') ]));
			const on = x => { const v = (x.lines || {})[String(l.id)]; return v ? v.up + v.down : 0; };
			const byP = {}, rows = [];
			(r.devices || []).forEach(x => {
				const b = on(x); if (!b) return;
				const d = devs.filter(y => y.id == x.id)[0];
				if (d && d.person) byP[d.person] = (byP[d.person] || 0) + b;
				else rows.push({ name: d ? hn.deviceName(d) : (x.id == 'guest' ? _('Guests') : (x.id == 'unknown' ? _('Unknown', 'Virox') : x.id)), b });
			});
			Object.keys(byP).forEach(k => { const q = people.filter(y => y.id == k)[0]; rows.push({ name: q ? q.name : k, b: byP[k], person: true }); });
			rows.sort((a, b) => b.b - a.b);
			const total = rows.reduce((t, x) => t + x.b, 0) || 1, first = ((r.days || [])[0] || {}).day;
			box.replaceChildren(
				E('h5', {}, [ fmt.sentence(_('Who used it since %s'), [ fmt.date(l.cycle_start) ]) ]),
				rows.length ? E('ul', { 'class': 'vx-list' }, rows.slice(0, 30).map(x => E('li', {}, [
					E('span', { 'class': 'vx-name' }, [ x.person ? E('b', {}, [ fmt.name(x.name) ]) : fmt.name(x.name) ]),
					E('span', {}, [ fmt.bytes(x.b), ' ', E('span', { 'class': 'vx-hint' }, [ fmt.percent(x.b * 100 / total) ]) ]) ]))) : hn.empty(_('No usage in this cycle yet.')),
				first && first > l.cycle_start ? E('p', { 'class': 'vx-hint' }, [ fmt.sentence(_('The router counted by device from %s; the days before and a correction with the company figure are in the line total only.'), [ fmt.date(first) ]) ]) : ''
			);
		}).catch(() => box.replaceChildren(E('p', { 'class': 'vx-hint' }, [ _('The list could not be read.') ])));
		return box;
	},

	linesCard(ls, dv, pp) {
		const card = l => {
			const pkg = l.package_mb * fmt.MB, used = l.used_mb * fmt.MB;
			const pct = l.package_mb ? Math.min(100, Math.round(l.used_mb * 100 / l.package_mb)) : 0;
			const rem = E('input', { 'type': 'number', 'lang': 'en', 'inputmode': 'decimal', 'min': '0', 'step': '0.1', 'dir': 'ltr', 'aria-label': _('Remaining at the company (GB)') });
			const fc = l.days_left != null && l.package_mb && !l.used_up ? new Date(Date.now() + l.days_left * 864e5) : null;
			return E('div', { 'class': 'vx-line-use' }, [
				E('h4', { 'class': 'vx-line-title' }, [ E('span', { 'class': 'vx-dot', 'style': 'background:' + (l.colour || '#2563eb') }), fmt.name(hn.lineName(l)) ]),
				l.package_mb ? E('div', {}, [
					E('p', { 'class': 'vx-big' }, [ fmt.leftOf(Math.max(0, pkg - used), pkg) ]),
					E('div', { 'class': 'vx-meter', 'role': 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) }, [
						E('div', { 'class': 'vx-meter-fill' + (pct >= 100 ? ' full' : (pct >= (l.warn || 80) ? ' warn' : '')), 'style': 'inline-size:%d%%'.format(pct) }) ]),
					E('p', {}, [ fmt.usedOf(used, pkg) ]),
					fc ? E('p', { 'class': 'vx-hint' }, [ fmt.sentence(_('At this rate it ends on %s'), [ fmt.date(Math.round(fc / 1000)) ]) ]) : '',
					E('details', {}, [
						E('summary', {}, [ _('The provider shows a different amount left?') ]),
						E('p', { 'class': 'vx-hint' }, [ _('Copy the figure the company shows; the router continues from it.') ]),
						E('div', { 'class': 'vx-inline' }, [ rem,
							E('button', { 'class': 'btn cbi-button-positive', 'click': () => hn.act(hn.api.lineCalibrate(l.id, hn.mbFromGb(rem.value) || 0), _('Saved.')).then(r => r && r.result !== false && hn.refresh()) }, [ _('Save') ]) ])
					])
				]) : E('p', {}, [ fmt.sentence(_('Used since the last renewal: %s'), [ fmt.bytes(used) ]), ' ',
					E('a', { 'href': L.url('admin/internet') + '#lines' }, [ _('Set the package size') ]) ]),
				// the cycle from its renewal day, and the one before (owner 2026-12-01)
				l.cycle_start ? E('p', { 'class': 'vx-hint' }, [ fmt.sentence(_('Since %s (renews on day %s)'), [ fmt.date(l.cycle_start), fmt.ltr(String(l.renew_day || 1)) ]) ]) : '',
				l.prev && (l.prev.used_mb || l.prev.complete) ? E('p', {}, [
					fmt.sentence(_('Last cycle: %s (%s to %s)'), [ fmt.bytes(l.prev.used_mb * fmt.MB), fmt.date(l.prev.start), fmt.date(l.prev.end) ]),
					l.prev.complete ? '' : E('span', { 'class': 'vx-hint' }, [ ' ', fmt.sentence(_('Counted from %s only, when the router started counting.'), [ fmt.date(l.prev.from) ]) ]) ]) : '',
				l.cycle_start && dv ? this.lineWho(l, dv, pp) : ''
			]);
		};
		return hn.card(_('Per line'), [ E('div', { 'class': 'vx-lines-use' }, ls.lines.map(card)) ]);
	},

	tiles(us) {
		const days = us.days || [];
		const down = days.reduce((s, d) => s + d.down, 0), up = days.reduce((s, d) => s + d.up, 0);
		const start = new Date(String(us.cycle.start) + 'T00:00:00');
		const passed = Math.max(1, Math.ceil((Date.now() - start) / 864e5));
		const tile = (label, value, cls) => E('div', { 'class': 'vx-stat' + (cls ? ' ' + cls : '') }, [ E('span', {}, [ label ]), E('b', {}, [ value ]) ]);
		return E('div', { 'class': 'vx-stats' }, [
			tile(_('Total this cycle'), fmt.bytes(down + up), 'blue'),
			tile(_('Download', 'Virox'), fmt.bytes(down)),
			tile(_('Upload', 'Virox'), fmt.bytes(up)),
			tile(_('Daily average'), fmt.bytes((down + up) / passed))
		]);
	},

	// the cycle day by day: one column per day, today in the strong colour
	daysCard(us) {
		const days = us.days || [];
		const head = E('div', { 'class': 'vx-card-head' }, [ E('h3', { 'class': 'vx-card-title' }, [ _('Day by day') ]),
			E('span', { 'class': 'vx-hint' }, [ fmt.sentence(_('Package cycle from %s to %s'), [ fmt.date(us.cycle.start), fmt.date(us.cycle.next) ]) ]) ]);
		if (!days.length) return E('section', { 'class': 'vx-card' }, [ head, hn.empty(_('No usage in this cycle yet.')) ]);
		const max = Math.max(...days.map(d => d.up + d.down), 1);
		const today = new Date(); const iso = '%04d-%02d-%02d'.format(today.getFullYear(), today.getMonth() + 1, today.getDate());
		return E('section', { 'class': 'vx-card' }, [
			head,
			E('div', { 'class': 'vx-chart-wrap' }, [
			E('div', { 'class': 'vx-chart', 'role': 'img', 'aria-label': _('Usage per day') }, days.map(d => {
				const t = d.up + d.down;
				return E('div', { 'class': 'vx-chart-col', 'title': fmt.bytesText(t) }, [
					E('i', { 'class': d.day == iso ? 'today' : '', 'style': 'block-size:%.1f%%'.format(Math.max(1, t * 100 / max)) }) ]);
			})),
			E('div', { 'class': 'vx-chart-labels', 'aria-hidden': 'true' }, days.map(d => E('span', { 'dir': 'ltr' }, [ d.day.slice(8) + '/' + d.day.slice(5, 7) ]))) ])
		]);
	},

	// who used what this cycle: one bar per device (and the router itself, guests, unknown)
	whoCard(dv, pp, part) {
		const rows = dv.devices.map(d => ({ name: fmt.name(hn.deviceName(d)), online: d.online, cycle: d.usage.cycle_up + d.usage.cycle_down }));
		const router = dv.router, unk = dv.unknown, gst = dv.guest;
		if (router && (router.cycle_up + router.cycle_down) > 0)
			rows.push({ name: _('The router itself'), cycle: router.cycle_up + router.cycle_down, special: true });
		if (gst && (gst.cycle_up + gst.cycle_down) > 0)
			rows.push({ name: _('Guests'), cycle: gst.cycle_up + gst.cycle_down, special: true });
		if (unk && (unk.cycle_up + unk.cycle_down) > 0)
			rows.push({ name: _('Unknown', 'Virox'), cycle: unk.cycle_up + unk.cycle_down, special: true });
		const shown = rows.filter(r => r.cycle > 0).sort((a, b) => b.cycle - a.cycle);
		const total = shown.reduce((s, r) => s + r.cycle, 0) || 1, max = Math.max(1, ...shown.map(r => r.cycle));
		const people = (pp.people || []).map(p => {
			const mine = dv.devices.filter(d => d.person == p.id);
			return { name: p.name, cycle: mine.reduce((s, d) => s + d.usage.cycle_up + d.usage.cycle_down, 0) };
		}).sort((a, b) => b.cycle - a.cycle);
		const bar = r => E('div', { 'class': 'vx-topbar' + (r.special ? ' vx-special' : '') }, [
			E('span', { 'class': 'vx-topbar-name' }, [ r.special ? '' : E('span', { 'class': 'vx-dot' + (r.online ? ' on' : ''), 'aria-hidden': 'true' }), r.name ]),
			E('span', { 'class': 'vx-topbar-track', 'aria-hidden': 'true' }, [ E('i', { 'style': 'inline-size:%.1f%%'.format(r.cycle * 100 / max) }) ]),
			E('b', {}, [ fmt.bytes(r.cycle), ' ', E('span', { 'class': 'vx-hint' }, [ fmt.percent(r.cycle * 100 / total) ]) ])
		]);
		// one part of the tabs below (owner 2026-11-29): by device, or by person
		if (part == 'people')
			return E('section', { 'class': 'vx-card' }, [
				people.length ? E('div', { 'class': 'vx-topbars' }, people.map(p => bar({ name: fmt.name(p.name), cycle: p.cycle, special: true })))
					: hn.empty(_('No people yet. Group devices under a person on the Devices page.')) ]);
		return E('section', { 'class': 'vx-card' }, [
			shown.length ? E('div', { 'class': 'vx-topbars' }, shown.map(bar)) : hn.empty(_('No usage in this cycle yet.')),
			E('p', { 'class': 'vx-hint' }, [ _('"The router itself" is its own traffic (clock, name lookups, updates). "Unknown" is traffic that could not be given to a device.') ])
		]);
	},

	// one device, one person or the house between two days (owner 2026-11-20): pick, then the
	// totals, the days as columns and, for the house or a person, who used what
	rangeCard(dv, pp, us) {
		const iso = d => '%04d-%02d-%02d'.format(d.getFullYear(), d.getMonth() + 1, d.getDate());
		const today = new Date(), ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
		const nameOf = id => {
			if (id == 'router') return _('The router itself');
			if (id == 'guest') return _('Guests');
			if (id == 'unknown') return _('Unknown', 'Virox');
			if (id == 'removed') return _('Removed devices');
			const d = (dv.devices || []).filter(x => x.id == id)[0];
			return d ? fmt.name(hn.deviceName(d)) : fmt.ltr(id);
		};
		const opt = (v, t) => E('option', { 'value': v }, [ t ]);
		const sel = E('select', { 'id': 'vx-r-target' }, [
			opt('', _('The whole house')),
			(pp.people || []).length ? E('optgroup', { 'label': _('People') }, pp.people.map(p => opt(p.id, p.name))) : '',
			E('optgroup', { 'label': _('Devices') }, (dv.devices || []).map(d => opt(d.id, hn.deviceName(d)))),
			E('optgroup', { 'label': _('Other') }, [ opt('router', _('The router itself')), opt('guest', _('Guests')), opt('unknown', _('Unknown', 'Virox')) ])
		]);
		const from = E('input', { 'id': 'vx-r-from', 'type': 'date', 'dir': 'ltr', 'value': String(us.cycle.start || ago(29)), 'max': iso(today) });
		const to = E('input', { 'id': 'vx-r-to', 'type': 'date', 'dir': 'ltr', 'value': iso(today), 'max': iso(today) });
		const out = E('div', { 'class': 'vx-range-out', 'aria-live': 'polite' });
		const tile = (label, value, cls) => E('div', { 'class': 'vx-stat' + (cls ? ' ' + cls : '') }, [ E('span', {}, [ label ]), E('b', {}, [ value ]) ]);
		const show = () => {
			if (!from.value || !to.value || from.value > to.value) { out.replaceChildren(hn.empty(_('Choose a start day before the end day.'))); return; }
			out.replaceChildren(E('p', { 'class': 'vx-hint' }, [ _('Loading…') ]));
			// (a call that cannot even be made, e.g. an old helper file, ends in the same message)
			Promise.resolve().then(() => hn.api.usageRange(sel.value, from.value, to.value)).then(r => {
				if (!r || r.result === false) { out.replaceChildren(hn.empty(_('This range cannot be shown (at most one year).'))); return; }
				const tot = r.total.up + r.total.down;
				// every day of the range (up to two months) as a column, empty days too
				let days = r.days;
				const n = Math.round((new Date(r.to + 'T00:00:00') - new Date(r.from + 'T00:00:00')) / 864e5) + 1;
				if (n <= 62) {
					const have = {}; days.forEach(d => have[d.day] = d); days = [];
					for (let i = 0; i < n; i++) { const d = new Date(r.from + 'T00:00:00'); d.setDate(d.getDate() + i); const k = iso(d); days.push(have[k] || { day: k, up: 0, down: 0 }); }
				}
				const max = Math.max(1, ...days.map(d => d.up + d.down));
				const who = (sel.value == '' || sel.value[0] == 'p') ? r.devices.filter(d => d.up + d.down > 0) : [];
				const wmax = Math.max(1, ...who.map(d => d.up + d.down));
				// two lines (B9, owner 2026-11-20: each line counted on its own): the same usage per line
				const lines = r.lines || null;
				const lname = l => hn.lineName({ id: l.line, name: l.name });
				const split = d => (lines && d.lines) ? E('small', { 'class': 'vx-hint vx-topbar-lines' }, [
					lines.map(l => d.lines[l.line] ? '%s: %s'.format(lname(l), fmt.bytesText(d.lines[l.line].up + d.lines[l.line].down)) : null).filter(x => x).join(' · ') ]) : '';
				out.replaceChildren(
					E('div', { 'class': 'vx-stats' }, [
						tile(_('Total'), fmt.bytes(tot), 'blue'),
						tile(_('Download', 'Virox'), fmt.bytes(r.total.down)),
						tile(_('Upload', 'Virox'), fmt.bytes(r.total.up)),
						tile(_('Daily average'), fmt.bytes(tot / Math.max(1, n)))
					]),
					lines ? E('div', {}, [
						E('h4', { 'class': 'vx-range-sub' }, [ _('Per line') ]),
						lines.length ? E('div', { 'class': 'vx-stats' }, lines.map(l => tile(lname(l), fmt.bytes(l.up + l.down)))) : hn.empty(_('Nothing counted per line in these days yet.')),
						lines.length ? E('p', { 'class': 'vx-hint' }, [ _('The router\'s own traffic and the first minutes of a new device are in the total only.') ]) : ''
					]) : '',
					!tot ? hn.empty(_('No usage in these days.')) : E('div', {}, [
						E('div', { 'class': 'vx-chart-wrap' }, [
						E('div', { 'class': 'vx-chart', 'role': 'img', 'aria-label': _('Usage per day') }, days.map(d => E('div', { 'class': 'vx-chart-col', 'title': d.day + ': ' + fmt.bytesText(d.up + d.down) }, [
							E('i', { 'style': 'block-size:%.1f%%'.format(Math.max(1, (d.up + d.down) * 100 / max)) }) ]))),
						days.length <= 62 ? E('div', { 'class': 'vx-chart-labels', 'aria-hidden': 'true' }, days.map(d => E('span', { 'dir': 'ltr' }, [ d.day.slice(8) + '/' + d.day.slice(5, 7) ]))) : '' ])
					]),
					who.length ? E('div', { 'class': 'vx-topbars' }, who.map(d => E('div', { 'class': 'vx-topbar' }, [
						E('span', { 'class': 'vx-topbar-name' }, [ nameOf(d.id), split(d) ]),
						E('span', { 'class': 'vx-topbar-track', 'aria-hidden': 'true' }, [ E('i', { 'style': 'inline-size:%.1f%%'.format((d.up + d.down) * 100 / wmax) }) ]),
						E('b', {}, [ fmt.bytes(d.up + d.down), ' ', E('span', { 'class': 'vx-hint' }, [ fmt.percent((d.up + d.down) * 100 / Math.max(1, tot)) ]) ])
					]))) : ''
				);
			}).catch(e => {
				// a page opened before an update has a login without the new method: log in again
				out.replaceChildren(E('p', { 'class': 'vx-alert danger' }, [
					/access|denied|permission/i.test(String(e && e.message || e)) ? _('Log out and log in again to see this (the router was updated).') : _('This could not be loaded. Try again.') ]));
			});
		};
		const quick = (label, f, t) => E('button', { 'class': 'btn cbi-button', 'type': 'button', 'click': () => { from.value = f; to.value = t; show(); } }, [ label ]);
		sel.addEventListener('change', show); from.addEventListener('change', show); to.addEventListener('change', show);
		setTimeout(show, 0);
		return E('section', { 'class': 'vx-card', 'id': 'vx-range' }, [
			E('h3', { 'class': 'vx-card-title' }, [ _('Usage of a device or a period') ]),
			// one compact row: a small label over each choice (the settings-page rows put the label at
			// one end and the box at the other, owner 2026-11-20)
			E('div', { 'class': 'vx-range-form' }, [
				E('label', { 'class': 'vx-range-f wide', 'for': 'vx-r-target' }, [ E('span', {}, [ _('Device or person') ]), sel ]),
				E('label', { 'class': 'vx-range-f', 'for': 'vx-r-from' }, [ E('span', {}, [ _('From') ]), from ]),
				E('label', { 'class': 'vx-range-f', 'for': 'vx-r-to' }, [ E('span', {}, [ _('To') ]), to ])
			]),
			E('div', { 'class': 'vx-chips', 'role': 'group', 'aria-label': _('Quick choice') }, [
				quick(_('Today'), iso(today), iso(today)),
				quick(_('Yesterday'), ago(1), ago(1)),
				quick(_('Last 7 days'), ago(6), iso(today)),
				quick(_('Last 30 days'), ago(29), iso(today)),
				quick(_('This package cycle'), String(us.cycle.start), iso(today))
			]),
			out
		]);
	},

	render(data) {
		hn.page(this);
		if (!data) return hn.failed();
		const [ us, dv, pp, ls ] = data;
		const two = ls && ls.enabled && (ls.lines || []).length > 1;
		return E('div', { 'class': 'vx-page vx-usage-page' }, [
			E('h1', {}, [ _('Usage') ]),
			E('p', { 'class': 'vx-sub' }, [ _('How much the house used, day by day and device by device, against the package.') ]),
			this.tiles(us),
			// who used what this cycle, in tabs (sitemap-proposed.md): by device, by person, by line
			hn.tabs([
				{ id: 'devices', label: _('By device'), pane: () => this.whoCard(dv, pp, 'devices') },
				{ id: 'people', label: _('By person'), pane: () => this.whoCard(dv, pp, 'people') },
				// one line: the house package and the line's own cycle (owner 2026-12-01)
				{ id: 'lines', label: two ? _('By line') : _('Package'), pane: () => two ? this.linesCard(ls, dv, pp)
					: E('div', {}, [ this.packageCard(us), ls && (ls.lines || []).length ? this.linesCard(Object.assign({}, ls, { lines: ls.lines.slice(0, 1) }), dv, pp) : '' ]) }
			], [ 'devices', 'people', 'lines' ].indexOf((location.hash || '').slice(1)) >= 0 ? location.hash.slice(1) : null),
			this.rangeCard(dv, pp, us), this.daysCard(us)
		]);
	},

	handleSave: null, handleSaveApply: null, handleReset: null
});
