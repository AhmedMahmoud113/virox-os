#!/bin/sh
# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Schema 8 (owner 2026-12-01, turning 5 GHz on: "a phone must not stay on a weak 5 GHz"). With
# schema 4's values an iPhone stayed on the main router's 5 GHz at -75 dBm with 71 % of its
# packets sent again: it was asked to move only under -75 and only to a radio 8 dB better. Now:
#  - below -67 dBm the phone is asked to look around (802.11k);
#  - below -72 dBm it is asked to move (802.11v, fast with 802.11r) to a radio 6 dB better: the
#    2.4 GHz radio of the same unit or a nearer unit;
#  - wifi-power keeps a device under -72 dBm off 5 GHz when it joins.
# Only schema 4's own values are changed; a value the owner set in LuCI's usteer page stays.
[ -f /etc/config/usteer ] || exit 0
s="$(uci -q show usteer | sed -n 's/^usteer\.\([^.=]*\)=usteer$/\1/p' | head -n 1)"
[ -n "$s" ] || exit 0
swap() { v="$(uci -q get "usteer.$s.$1")"; [ -z "$v" ] || [ "$v" = "$2" ] && uci set "usteer.$s.$1=$3"; }
swap roam_scan_snr -70 -67
swap roam_trigger_snr -75 -72
swap signal_diff_threshold 8 6
uci commit usteer
pidof usteerd >/dev/null 2>&1 && /etc/init.d/usteer reload >/dev/null 2>&1
exit 0
