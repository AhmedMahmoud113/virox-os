// SPDX-License-Identifier: Apache-2.0
// Virox menu (BUILD-PLAN sections 10.4, 10a, 10b). Based on menu-argon.js of luci-theme-argon
// v2.4.3 (Copyright 2020 Jerrykuku, Apache-2.0, LICENSE.argon): the sidebar, its slide
// animation, the open/close toggle on phones, the complete LuCI menu and the tab menu.
// Virox (owner, 2026-11-19: one sidebar, organised like Argon on a normal router): our pages first
// (Home, Devices, Usage, Control, Internet, Wi-Fi, Settings; "My devices" for a family login), then under the
// heading "Advanced settings" the LuCI categories as Argon shows them (each opens in place), then
// "Sign out". Nothing of LuCI is removed. No menu modes. Quick setup is reached from Settings.
// The sidebar is on the left in both languages (owner, 2026-11-18; virox.css). Latin and number
// runs in Arabic text are isolated.
'use strict';
'require baseclass';
'require ui';

// owner 2026-12-02: a page of the router left open, even in the background, keeps the sign-in.
// LuCI ends a session after an hour without a call; one small call every 4 minutes renews it.
// Off on this browser when "Stay signed in" is off (Settings, Display and language).
(function () {
	if (window.vxKeepAlive) return;
	window.vxKeepAlive = window.setInterval(function () {
		var on = true;
		try { on = window.localStorage.getItem('vx-keep') !== '0'; } catch (e) {}
		if (!on || !L.env || !L.env.sessionid) return;
		L.require('rpc').then(function (rpc) {
			return rpc.declare({ object: 'session', method: 'access', params: [ 'scope', 'object', 'function' ] })('uci', 'luci', 'read');
		}).catch(function () {});
	}, 240000);
})();

const SIMPLE = [ 'home', 'devices', 'map', 'usage', 'control', 'internet', 'wifi', 'wake', 'settings', 'me' ];
// owner 2026-11-29 (docs: sitemap-proposed.md): the map is a part of Devices and the computers a
// part of Settings; their pages stay, reached from those parts, not from the top of the menu
const NOT_TOP = [ 'map', 'wake' ];
// the parts of our pages, opened in the menu like the "Advanced settings" categories (owner
// 2026-11-29: "their look, the mouse and the speed are better"): [ page, #part or '', title ]
const PARTS = {
	devices: [ [ 'devices', '', 'Devices' ], [ 'devices', 'people', 'People' ], [ 'map', '', 'Network map' ] ],
	control: [ [ 'control', 'times', 'Times' ], [ 'control', 'limits', 'Limits' ], [ 'control', 'sites', 'Sites and kids' ], [ 'control', 'newdev', 'New devices' ] ],
	internet: [ [ 'internet', 'lines', 'Lines and packages' ], [ 'internet', 'ping', 'Quality and ping' ],
	            [ 'internet', 'wifiwan', 'Internet from Wi-Fi' ], [ 'internet', 'vpn', 'VPN' ], [ 'internet', 'ports', 'Open ports' ] ],
	wifi: [ [ 'wifi', 'wifi', 'Wi-Fi' ], [ 'wifi', 'guest', 'Guest network' ], [ 'wifi', 'aps', 'Access points' ], [ 'wifi', 'identity', 'Personal passwords' ],
	        [ 'wifi', 'schedule', 'Wi-Fi and lights times' ] ],
	usage: [ [ 'usage', 'devices', 'By device' ], [ 'usage', 'people', 'By person' ], [ 'usage', 'lines', 'By line' ] ],
	settings: [ [ 'settings', 'family', 'Family logins' ], [ 'wake', '', 'Computers' ], [ 'settings', 'update', 'Update' ], [ 'settings', 'restart', 'Scheduled restart' ], [ 'settings', 'backup', 'Help and backup' ],
	            [ 'settings', 'addresses', 'Addresses' ], [ 'settings', 'usb', 'USB disk and printer' ],
	            [ 'settings', 'display', 'Display and language' ], [ 'settings', 'router', 'Router and sign-out' ] ]
};
// parts an access point has not (its internet comes from the main router)
const ROUTER_ONLY = { 'internet#wifiwan': 1, 'internet#vpn': 1, 'internet#ports': 1 };
// the page a menu item belongs to (the map is Devices, the computers Settings)
const OWNER = { map: 'devices', wake: 'settings' };
// menu icons (icon/<name>.svg, shown as a CSS mask) for our pages
const ICON = { home: 'home', devices: 'monitor', map: 'network', usage: 'statistics', control: 'control', internet: 'transfer', wifi: 'wifi', wake: 'power', settings: 'system',
               me: 'user', logout: 'logout' };

// our own translation context: LuCI's catalog has the same English words ("Settings") with
// other spellings, and the last catalog loaded would win (docs/ar/glossary.md)
function title(child) {
	const t = _(child.title, 'Virox menu');
	return t != child.title ? t : _(child.title);
}

// 10a item 2: on a right-to-left page, a run of Latin letters or digits inside Arabic text (a
// translated sentence like "اكتب رقم MAC" or "القيمة المعتادة 40") is put into its own
// <bdi dir="ltr">, so it can never mix with the words around it. Translations cannot carry markup,
// so this is done on the page: once, and again for everything the page adds later.
const AR = /[؀-ۿ]/;
const RUN = /[A-Za-z0-9][A-Za-z0-9.,:%+_\/-]*(?:\s+[A-Za-z0-9][A-Za-z0-9.,:%+_\/-]*)*/g;
const SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, BDI: 1, INPUT: 1, SELECT: 1, CODE: 1, PRE: 1, svg: 1 };

function isolateText(n) {
	const t = n.nodeValue;
	if (!AR.test(t) || !/[A-Za-z0-9]/.test(t)) return;
	for (let e = n.parentElement; e; e = e.parentElement) {
		if (SKIP[e.tagName] || e.getAttribute('dir') == 'ltr') return;
		if (e.id == 'maincontent' || e.tagName == 'HEADER' || e.tagName == 'BODY') break;
	}
	const frag = document.createDocumentFragment();
	let last = 0;
	t.replace(RUN, (run, at) => {
		if (at > last) frag.appendChild(document.createTextNode(t.slice(last, at)));
		frag.appendChild(E('bdi', { 'dir': 'ltr' }, [ run ]));
		last = at + run.length;
	});
	if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
	n.parentNode.replaceChild(frag, n);
}

function isolateTree(node) {
	if (node.nodeType == 3) return isolateText(node);
	if (node.nodeType != 1 || SKIP[node.tagName]) return;
	const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
	const list = [];
	for (let n; (n = w.nextNode());) list.push(n);
	list.forEach(isolateText);
}

function startIsolation() {
	if (document.documentElement.dir != 'rtl' || !window.MutationObserver) return;
	const roots = [ document.getElementById('maincontent'), document.querySelector('header'), document.getElementById('modal_overlay') ].filter(x => x);
	roots.forEach(isolateTree);
	const mo = new MutationObserver(list => list.forEach(r => {
		if (r.type == 'characterData') isolateText(r.target);
		else r.addedNodes.forEach(isolateTree);
	}));
	roots.forEach(r => mo.observe(r, { 'childList': true, 'subtree': true, 'characterData': true }));
	// the modal overlay may be created later
	new MutationObserver(() => {
		const o = document.getElementById('modal_overlay');
		if (o && !o.dataset.vxIso) { o.dataset.vxIso = '1'; isolateTree(o); mo.observe(o, { 'childList': true, 'subtree': true, 'characterData': true }); }
	}).observe(document.body, { 'childList': true });
}

/**
 * Native JavaScript slide animation utilities
 * Replaces jQuery slideUp/slideDown functionality with better performance
 */
const SlideAnimations = {
	/**
	 * Animation durations in milliseconds
	 */
	durations: {
		fast: 200,
		normal: 400,
		slow: 600
	},

	getDuration: function(duration) {
		if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
			return 0;

		return typeof duration === 'string' ?
			(this.durations[duration] || this.durations.normal) :
			(duration || this.durations.normal);
	},

	/**
	 * Map to track running animations and their cleanup functions
	 */
	runningAnimations: new WeakMap(),

	/**
	 * Slide element down (show) with animation
	 * @param {Element} element - DOM element to animate
	 * @param {string|number} duration - Animation duration ('fast', 'normal', 'slow' or milliseconds)
	 * @param {function} callback - Optional callback function when animation completes
	 */
	slideDown: function(element, duration, callback) {
		if (!element) {
			console.warn('SlideAnimations.slideDown: No element provided');
			return;
		}
		
		// Stop any existing animation on this element
		this.stop(element);
		
		// Convert duration string to milliseconds
		const animDuration = this.getDuration(duration);
		
		// Store original styles
		const originalStyles = {
			display: element.style.display,
			overflow: element.style.overflow,
			height: element.style.height,
			transition: element.style.transition
		};
		
		// Set initial state for animation
		element.style.display = 'block';
		element.style.overflow = 'hidden';
		element.style.height = '0px';
		element.style.transition = `height ${animDuration}ms ease-out`;
		
		// Force reflow to ensure initial state is applied
		element.offsetHeight;
		
		// Get the target height
		const targetHeight = element.scrollHeight;
		
		// Animate to full height
		element.style.height = targetHeight + 'px';
		
		// Set up cleanup function
		const cleanup = () => {
			element.style.height = originalStyles.height || '';
			element.style.overflow = originalStyles.overflow || '';
			element.style.transition = originalStyles.transition || '';
			
			// Remove from running animations map
			this.runningAnimations.delete(element);
			
			if (callback && typeof callback === 'function') {
				try {
					callback.call(element);
				} catch (e) {
					console.error('SlideAnimations callback error:', e);
				}
			}
		};
		
		// Store cleanup function for potential cancellation
		const timeoutId = setTimeout(cleanup, animDuration);
		this.runningAnimations.set(element, { timeoutId, cleanup });
	},

	/**
	 * Slide element up (hide) with animation
	 * @param {Element} element - DOM element to animate
	 * @param {string|number} duration - Animation duration ('fast', 'normal', 'slow' or milliseconds)
	 * @param {function} callback - Optional callback function when animation completes
	 */
	slideUp: function(element, duration, callback) {
		if (!element) {
			console.warn('SlideAnimations.slideUp: No element provided');
			return;
		}
		
		// Stop any existing animation on this element
		this.stop(element);
		
		// Convert duration string to milliseconds
		const animDuration = this.getDuration(duration);
		
		// Store original styles
		const originalStyles = {
			display: element.style.display,
			overflow: element.style.overflow,
			height: element.style.height,
			transition: element.style.transition
		};
		
		// Get current height before hiding
		const currentHeight = element.scrollHeight;
		
		// Set initial state for animation
		element.style.overflow = 'hidden';
		element.style.height = currentHeight + 'px';
		element.style.transition = `height ${animDuration}ms ease-out`;
		
		// Force reflow to ensure initial state is applied
		element.offsetHeight;
		
		// Animate to zero height
		element.style.height = '0px';
		
		// Set up cleanup function
		const cleanup = () => {
			element.style.display = 'none';
			element.style.height = originalStyles.height || '';
			element.style.overflow = originalStyles.overflow || '';
			element.style.transition = originalStyles.transition || '';
			
			// Remove from running animations map
			this.runningAnimations.delete(element);
			
			if (callback && typeof callback === 'function') {
				try {
					callback.call(element);
				} catch (e) {
					console.error('SlideAnimations callback error:', e);
				}
			}
		};
		
		// Store cleanup function for potential cancellation
		const timeoutId = setTimeout(cleanup, animDuration);
		this.runningAnimations.set(element, { timeoutId, cleanup });
	},

	/**
	 * Stop all running animations on an element
	 * @param {Element} element - DOM element to stop animations on
	 */
	stop: function(element) {
		if (!element) return;
		
		const animationData = this.runningAnimations.get(element);
		if (animationData) {
			// Clear the timeout
			clearTimeout(animationData.timeoutId);
			
			// Run cleanup immediately
			animationData.cleanup();
		}
		
		// Clear transition to immediately stop any CSS animation
		element.style.transition = '';
		
		// Force reflow to apply changes immediately
		element.offsetHeight;
	},

	/**
	 * Check if element has running animation
	 * @param {Element} element - DOM element to check
	 * @returns {boolean} - True if element has running animation
	 */
	isAnimating: function(element) {
		return this.runningAnimations.has(element);
	}
};

/**
 * Argon Theme Menu Module
 * Handles rendering and interaction of the main navigation menu and sidebar
 */
return baseclass.extend({
	/**
	 * Initialize the menu module
	 * Load menu data and trigger rendering
	 */
	__init__: function () {
		this.bindSidebarToggle();
		this.patchDynamicListFocus();
		ui.menu.load().then(L.bind(this.render, this));
		startIsolation();
	},

	patchDynamicListFocus: function () {
		var prototype = ui.Dropdown && ui.Dropdown.prototype;
		var setFocus = prototype && prototype.setFocus;
		if (typeof setFocus !== 'function' || setFocus.argonDynamicListGuard)
			return;

		var guardedFocus = function (node, item) {
			// A DynamicList change handler can consume a newly created option
			// before Dropdown.createItems() tries to scroll and focus it.
			if (item && !item.parentNode && node && node.closest('.cbi-dynlist'))
				return;
			return setFocus.apply(this, arguments);
		};
		guardedFocus.argonDynamicListGuard = true;
		prototype.setFocus = guardedFocus;
	},

	bindSidebarToggle: function () {
		var sidebarToggle = document.querySelector('.showSide');
		var darkMask = document.querySelector('.darkMask');
		// Navigation is synchronous: keep its controls enabled and focused.
		var toggle = L.bind(this.handleSidebarToggle, this);

		if (sidebarToggle)
			sidebarToggle.addEventListener('click', toggle);
		if (darkMask)
			darkMask.addEventListener('click', toggle);

		document.addEventListener('keydown', function(ev) {
			if (ev.key === 'Escape' && sidebarToggle && sidebarToggle.classList.contains('active')) {
				sidebarToggle.click();
				sidebarToggle.focus();
			}
		});
	},

	/**
	 * Main render function for the menu system
	 * @param {Object} tree - Menu tree structure from LuCI
	 */
	render: function (tree) {
		var node = tree;
		var url = '';

		this.renderModeMenu(node);

		// Render tab menu if we're deep enough in the navigation hierarchy
		if (L.env.dispatchpath.length >= 3) {
			for (var i = 0; i < 3 && node; i++) {
				// A cached menu can predate the current page's route.
				node = node.children ? node.children[L.env.dispatchpath[i]] : null;
				url = url + (url ? '/' : '') + L.env.dispatchpath[i];
			}

			if (node) {
				this.renderTabMenu(node, url);
			}
		}
	},

	/**
	 * Handle menu expand/collapse functionality
	 * Manages the sliding animation and active states of menu items
	 * @param {Event} ev - Click event from menu item
	 */
	handleMenuExpand: function (ev) {
		// The click may originate on the SVG icon inside the navigation link.
		var target = ev.currentTarget;
		var slide = target.parentNode;
		var slideMenu = target.nextElementSibling;
		var shouldCollapse = false;

		// Close all currently active submenus
		var activeMenus = document.querySelectorAll('.main .main-left .nav > li > ul.active');
		activeMenus.forEach(function (ul) {
			// Stop any running animations and slide up
			SlideAnimations.stop(ul);
			// Remove active classes immediately when starting slideUp animation
			ul.classList.remove('active');
			ul.previousElementSibling.classList.remove('active');
			SlideAnimations.slideUp(ul, 'fast');
			
			// Check if we're clicking on an already open menu (should collapse it)
			if (!shouldCollapse && ul === slideMenu) {
				shouldCollapse = true;
			}
		});

		// Exit if there's no submenu to show
		if (!slideMenu) {
			return;
		}

		// Open the submenu if it's not already open
		if (!shouldCollapse) {
			// Find the slide menu within the slide element
			var slideMenuElement = slide.querySelector(".slide-menu");
			if (slideMenuElement) {
				// Add active classes immediately when starting slideDown animation
				slideMenu.classList.add('active');
				target.classList.add('active');
				SlideAnimations.slideDown(slideMenuElement, 'fast');
			}
			target.blur(); // Remove focus from the clicked element
		}
		
		// Prevent default link behavior and event bubbling
		ev.preventDefault();
		ev.stopPropagation();
	},

	/**
	 * Render the main navigation menu
	 * Creates hierarchical menu structure with active states and click handlers
	 * @param {Object} tree - Menu tree node to render
	 * @param {string} url - Base URL for menu items
	 * @param {number} level - Current nesting level (0-based)
	 * @returns {Element} - Generated menu element
	 */
	renderMenuIcon: function (name) {
		var KNOWN = [ 'status', 'system', 'services', 'network', 'vpn', 'nas', 'statistics', 'control',
			'monitor', 'user', 'logout', 'home', 'arrow', 'bandwidth_monitor', 'docker', 'transfer', 'wifi', 'power' ];
		name = ICON[name] || name;
		var filename = KNOWN.indexOf(name) !== -1 ? name + '.svg' : 'default.svg';

		return E('span', {
			'class': 'menu-icon',
			'aria-hidden': 'true',
			'data-icon': filename.slice(0, -4),
			'style': '--menu-icon: url("' + L.media('icon', filename) + '")'
		});
	},

	renderMainMenu: function (tree, url, level) {
		var currentLevel = (level || 0) + 1;
		var menuContainer = E('ul', { 'class': level ? 'slide-menu' : 'nav' });
		var children = ui.menu.getChildren(tree);

		// Don't render empty menus or menus deeper than 2 levels
		if (children.length === 0 || currentLevel > 2) {
			return E([]);
		}

		// Generate menu items for each child
		for (var i = 0; i < children.length; i++) {
			var child = children[i];
			var isActive = (
				(L.env.dispatchpath[currentLevel] === child.name) && 
				(L.env.dispatchpath[currentLevel - 1] === tree.name)
			);
			
			// Recursively render submenu
			var submenu = this.renderMainMenu(child, url + '/' + child.name, currentLevel);
			var hasChildren = submenu.children.length > 0;
			
			// Determine CSS classes based on state
			var slideClass = hasChildren ? 'slide' : null;
			var menuClass = hasChildren ? 'menu' : 'food';
			
			if (isActive) {
				menuContainer.classList.add('active');
				slideClass += " active";
				menuClass += " active";
			}

			// Create menu item with link and submenu
			var menuItem = E('li', { 'class': slideClass }, [
				E('a', {
					'href': L.url(url, child.name),
					'click': (currentLevel === 1) ? ui.createHandlerFn(this, 'handleMenuExpand') : null,
					'class': menuClass,
					'data-title': child.title.replace(/ /g, "_"), // More robust space replacement
				}, currentLevel === 1 ? [this.renderMenuIcon(child.name), _(child.title)] : [_(child.title)]),
				submenu
			]);
			
			menuContainer.appendChild(menuItem);
		}

		// Append to main menu container if this is the top level
		if (currentLevel === 1) {
			var mainMenuElement = document.querySelector('#mainmenu');
			if (mainMenuElement) {
				mainMenuElement.appendChild(menuContainer);
				mainMenuElement.style.display = '';
			}
		}
		
		return menuContainer;
	},

	// our pages, then "Advanced settings" with the LuCI categories (Argon's own items), then "Sign out"
	renderViroxMenu: function (tree, url) {
		var children = ui.menu.getChildren(tree);
		var here = L.env.dispatchpath[1] || 'home';
		var top = OWNER[here] || here;
		var nav = E('ul', { 'class': 'nav', 'aria-label': _('Main menu') });
		// "My devices" is the family-login page: an admin (who has Home) does not get it
		var admin = children.some(function (c) { return c.name == 'home'; });
		var exists = {};
		children.forEach(function (c) { exists[c.name] = true; });
		var hash = (location.hash || '').replace(/^#/, '');
		children.filter(function (c) { return SIMPLE.indexOf(c.name) >= 0 && NOT_TOP.indexOf(c.name) < 0 && !(admin && c.name == 'me'); }).forEach(L.bind(function (child) {
			var on = (top == child.name);
			var onAP = document.body.dataset.vxMode == 'ap';
			var parts = (PARTS[child.name] || []).filter(function (p) { return exists[p[0]] && !(onAP && ROUTER_ONLY[p[0] + '#' + p[1]]); });
			if (!parts.length) {
				nav.appendChild(E('li', { 'class': on ? 'active' : '' }, [
					E('a', { 'class': 'food vx-own' + (on ? ' active' : ''), 'href': L.url(url, child.name), 'aria-current': on ? 'page' : null, 'data-page': child.name },
						[ this.renderMenuIcon(child.name), E('span', {}, [ title(child) ]) ]) ]));
				return;
			}
			// a page with parts opens like an "Advanced settings" category: the parts slide out below
			var sub = E('ul', { 'class': 'slide-menu' + (on ? ' active' : ''), 'style': on ? 'display:block' : null });
			parts.forEach(function (p, i) {
				var cur = on && here == p[0] && (p[1] == hash || (!hash && i == 0) || (!p[1] && here != child.name));
				sub.appendChild(E('li', { 'class': cur ? 'active' : '' }, [
					E('a', { 'href': L.url(url, p[0]) + (p[1] ? '#' + p[1] : ''), 'aria-current': cur ? 'page' : null,
						// a part of the page that is open: the page shows it at once (no new load)
						'click': function (ev) {
							sub.querySelectorAll('li').forEach(function (li) { li.classList.remove('active'); });
							ev.currentTarget.parentNode.classList.add('active');
						} }, [ _(p[2], 'Virox menu') != p[2] ? _(p[2], 'Virox menu') : _(p[2]) ]) ]));
			});
			nav.appendChild(E('li', { 'class': 'slide' + (on ? ' active' : '') }, [
				E('a', { 'class': 'menu vx-own' + (on ? ' active' : ''), 'href': L.url(url, child.name), 'data-page': child.name,
					'click': ui.createHandlerFn(this, 'handleMenuExpand') },
					[ this.renderMenuIcon(child.name), E('span', {}, [ title(child) ]) ]),
				sub ]));
		}, this));
		var rest = children.filter(function (c) { return SIMPLE.indexOf(c.name) < 0 && c.name != 'logout' && c.name != 'setup'; });
		if (rest.length)
			nav.appendChild(E('li', { 'class': 'vx-side-label', 'role': 'presentation' }, [ _('Advanced settings') ]));
		rest.forEach(L.bind(function (child) {
			var submenu = this.renderMainMenu(child, url + '/' + child.name, 1);
			var has = submenu.children.length > 0;
			var on = (L.env.dispatchpath[1] === child.name);
			if (on && has) { submenu.classList.add('active'); submenu.style.display = 'block'; }
			nav.appendChild(E('li', { 'class': (has ? 'slide' : '') + (on ? ' active' : '') }, [
				E('a', { 'href': L.url(url, child.name), 'class': (has ? 'menu' : 'food') + (on ? ' active' : ''),
					'click': has ? ui.createHandlerFn(this, 'handleMenuExpand') : null, 'data-title': child.title.replace(/ /g, '_') },
					[ E('span', {}, [ title(child) ]) ]),
				submenu ]));
		}, this));
		if (children.some(function (c) { return c.name == 'logout'; }))
			nav.appendChild(E('li', { 'class': 'vx-side-end' }, [
				E('a', { 'class': 'food', 'href': L.url(url, 'logout'), 'data-title': 'Log_out' },
					[ E('span', {}, [ _('Sign out') ]) ]) ]));
		var main = document.querySelector('#mainmenu');
		if (main) {
			main.appendChild(nav);
			main.style.display = '';
		}
		// our page styles apply on our pages only; LuCI's pages keep Argon's own layout
		if (SIMPLE.concat([ 'setup' ]).indexOf(L.env.dispatchpath[1]) >= 0 || L.env.dispatchpath.length < 2)
			document.body.classList.add('vx-simple');
		return nav;
	},

	renderModeMenu: function (tree) {
		var menu = document.querySelector('#modemenu');
		var children = ui.menu.getChildren(tree);

		for (var i = 0; i < children.length; i++) {
			var isActive = (L.env.requestpath.length ? children[i].name == L.env.requestpath[0] : i == 0);
			menu.appendChild(E('li', {}, [
				E('a', {
					'href': L.url(children[i].name),
					'class': isActive ? 'active' : null
				}, [_(children[i].title)])
			]));
			if (isActive) {
				var simpleExists = ui.menu.getChildren(children[i]).some(function (c) { return SIMPLE.indexOf(c.name) >= 0; });
				if (simpleExists)
					this.renderViroxMenu(children[i], children[i].name);
				else
					this.renderMainMenu(children[i], children[i].name);
			}
		}
		if (menu.children.length > 1)
			menu.style.display = '';
	},

	/**
	 * Render tab navigation menu
	 * Creates horizontal tab menu for deeper navigation levels
	 * @param {Object} tree - Menu tree node to render
	 * @param {string} url - Base URL for tab items
	 * @param {number} level - Current nesting level (0-based)
	 * @returns {Element} - Generated tab menu element
	 */
	renderTabMenu: function (tree, url, level) {
		var container = document.querySelector('#tabmenu');
		var currentLevel = (level || 0) + 1;
		var tabContainer = E('ul', { 'class': 'tabs' });
		var children = ui.menu.getChildren(tree);
		var activeNode = null;

		// Don't render empty tab menus
		if (children.length === 0) {
			return E([]);
		}

		// Generate tab items for each child
		for (var i = 0; i < children.length; i++) {
			var child = children[i];
			var isActive = (L.env.dispatchpath[currentLevel + 2] === child.name);
			var activeClass = isActive ? ' active' : '';
			var className = 'tabmenu-item-%s %s'.format(child.name, activeClass);

			var tabItem = E('li', { 'class': className }, [
				E('a', { 'href': L.url(url, child.name) }, [_(child.title)])
			]);
			
			tabContainer.appendChild(tabItem);

			// Store reference to active node for recursive rendering
			if (isActive) {
				activeNode = child;
			}
		}

		// Append tab container to main tab menu element
		if (container) {
			container.appendChild(tabContainer);
			container.style.display = '';

			// Recursively render nested tab menus if there's an active node
			if (activeNode)
				this.renderTabMenu(activeNode, url + '/' + activeNode.name, currentLevel);
		}

		return tabContainer;
	},

	/**
	 * Handle sidebar toggle functionality
	 * Toggles the mobile/responsive sidebar menu visibility
	 * @param {Event} ev - Click event from sidebar toggle button or dark mask
	 */
	handleSidebarToggle: function (ev) {
		var showSideButton = document.querySelector('.showSide');
		var sidebar = document.querySelector('#mainmenu');
		var darkMask = document.querySelector('.darkMask');
		var scrollbarArea = document.querySelector('.main-right');

		// Check if any required elements are missing
		if (!showSideButton || !sidebar || !darkMask || !scrollbarArea) {
			console.warn('Sidebar toggle elements not found');
			return;
		}

		// Toggle sidebar visibility and related states
		if (showSideButton.classList.contains('active')) {
			// Close sidebar
			showSideButton.classList.remove('active');
			showSideButton.setAttribute('aria-expanded', 'false');
			sidebar.classList.remove('active');
			scrollbarArea.classList.remove('active');
			darkMask.classList.remove('active');
		} else {
			// Open sidebar
			showSideButton.classList.add('active');
			showSideButton.setAttribute('aria-expanded', 'true');
			sidebar.classList.add('active');
			scrollbarArea.classList.add('active');
			darkMask.classList.add('active');
		}
	}
});
