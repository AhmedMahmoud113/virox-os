#!/bin/sh
# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Schema 9 (owner 2026-12-01: "the ping jumps above 600 every so often"). With packet steering 1
# OpenWrt gives every network device one core: on the GAPM-7200 (MT7621) all the receive work of
# eth0 (every wired port, both lines and the download shapers) landed on cpu2, which was 93 % busy
# at a 24 Mbit download while the other cores idled; when it filled, every packet waited (61 ms
# to the router itself, 215 ms to the internet). Mode 2 spreads it over all cores (busiest 56 %,
# router 1 ms under the same download). A router set to 0 (off) by its owner stays off.
v="$(uci -q get network.@globals[0].packet_steering)"
[ "$v" = 0 ] && exit 0
[ "$v" = 2 ] && exit 0
uci -q get network.@globals[0] >/dev/null || uci add network globals >/dev/null
uci set network.@globals[0].packet_steering=2
uci commit network
[ -x /etc/init.d/packet_steering ] && /etc/init.d/packet_steering reload >/dev/null 2>&1
exit 0
