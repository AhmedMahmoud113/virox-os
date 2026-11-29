# Virox OS — OpenWrt firmware for the LG-7200 router (Mercury GAPM-7200, GAPD-7200)

Firmware for the **LG-7200** dual-band routers (**Mercury GAPM-7200** and **Davolink GAPD-7200**),
built on **OpenWrt 25.12**. It turns the router into a home router that anyone can run: who is
connected, how much each device uses, internet time for children, two internet lines, access points,
the DSL modem's line figures, all from simple pages in English and Arabic.

**Download:** [all versions](https://github.com/AhmedMahmoud113/virox-os/releases) (take the newest;
the file name says which board it is for) · **Install:** [docs/INSTALL.md](docs/INSTALL.md) ·
**Back to the old software:** [docs/RECOVERY.md](docs/RECOVERY.md)

> **Status: test versions (0.9.0 release candidates).** They run every day on real routers, but they
> are still test versions: back up your router first ([docs/BACKUP.md](docs/BACKUP.md)) and keep the
> way back ([docs/RECOVERY.md](docs/RECOVERY.md)) at hand.

<div dir="rtl">

## ‏بالعربي

‏**⁦Virox OS⁩** سوفتوير مجاني لراوتر **⁦LG-7200⁩** (الموديلين **⁦GAPM-7200⁩** و**⁦GAPD-7200⁩**) مبني على
‏**⁦OpenWrt⁩**. بيخلّي الراوتر سهل لأي حد في البيت: مين متصل، وكل جهاز استهلك قد إيه، ومواعيد ووقت
‏النت للأطفال، ووضع الأطفال وحظر المواقع، وخطين إنترنت مع بعض (زي خطين ⁦WE⁩)، ونقاط وصول (أكسس)
‏بتتظبط لوحدها، وقراءة أرقام خط التليفون من المودم. الصفحات بالعربي والإنجليزي.

- ‏**التحميل:** [كل النسخ](https://github.com/AhmedMahmoud113/virox-os/releases) — خد أحدث نسخة، واسم
  ‏الملف بيقول هي لأنهي موديل (بص على الستيكر اللي تحت الراوتر).
- ‏**التسطيب:** [⁦docs/INSTALL.md⁩](docs/INSTALL.md) — واعمل نسخة احتياطية الأول: [⁦docs/BACKUP.md⁩](docs/BACKUP.md).
- ‏**الرجوع للسوفتوير القديم:** [⁦docs/RECOVERY.md⁩](docs/RECOVERY.md).
- ‏**تنبيه:** دي نسخ تجريبية، شغالة كل يوم على راوترات حقيقية، لكن اعمل نسخة احتياطية قبل التسطيب.

‏كلمات البحث: سوفتوير راوتر ⁦LG-7200⁩، ‏تحديث راوتر ⁦LG 7200⁩، ⁦OpenWrt LG7200⁩، ‏راوتر ⁦WE⁩، ‏التحكم في
‏النت للأطفال، معرفة استهلاك كل جهاز، دمج خطين إنترنت، تقوية الواي فاي بأكسس.

</div>

## Which routers?

Two LG U+ routers, **each with its own image** (look at the label under the router):

| Label | Board | Image file name contains |
|---|---|---|
| **GAPM-7200** | Mercury, MediaTek MT7621 | `ramips-mt7621-mercury_gapm7200` |
| **GAPD-7200** | Davolink, Qualcomm IPQ4018 (the board of the ASUS RT-AC58U) | `ipq40xx-generic-davolink_gapd7200` |

An image does not start on the other board: installing the GAPM-7200 file on a GAPD-7200 left the
router unable to boot. Virox refuses the other board's file on its own update page and in "update
all", but the old system on a new router cannot tell them apart, so read the label first.
The GAPD-7200 image is new (BUILD-PLAN 16) and still in hardware testing.

The packages in `feed/` (devices, usage, controls, two lines, access points, the pages) are plain
OpenWrt 25.12 packages and could be built for other OpenWrt routers, but only these two boards are
supported.

## Guides

| Guide | For |
|---|---|
| [Back up the router first](docs/BACKUP.md) | before anything else |
| [Install Virox](docs/INSTALL.md) | step by step, for anyone |
| [When something goes wrong](docs/RECOVERY.md) | forgotten password, router does not start, back to the old software |
| [Breed, the rescue program](docs/BREED.md) | open Breed, full backup, install or restore from it |
| [Questions people ask](docs/FAQ.md) | usage, kids mode, family logins, updates |
| [USB disk and printer](docs/USB.md) | sharing a USB disk or printer |
| [Phones that change their MAC](docs/PHONE-MAC.md) | Android and iPhone settings |
| [API](docs/api.md) | for app makers: every action is a `virox.*` call |

## What it does

- **Home**: is the internet working, live speed, who is using the internet right now, the package
  (what is left, when it renews), outages, and one clear sentence for the latest alert.
- **Devices**: every device with its usage; switch its internet off, pause it, limit its speed or
  its usage, a daily internet time (with extra time for today), kids mode, block sites and apps
  for a while or until removed. Devices are grouped into **people**. For kids devices: the list of
  sites and apps they opened (names only, 7 days).
- **Usage**: per day, per device and per line, counted on the line itself; when the provider's app
  shows another figure, type it in and the count goes on from it.
- **Control**: off schedules, daily time, limits, kids mode, house filter, new devices (allow, or ask
  first).
- **Internet**: one or two lines (the second on port LAN 4), failover (also when a line loses packets),
  both lines together (a single download over both lines, while YouTube, Facebook and Cloudflare
  sites stay on one), borrowing, reconnect a line; **low ping for games and calls** (the upload
  follows the line by itself) and the ping, jitter and loss of each line over the day.
- **The DSL modem**: its page opens from the router even when browsers refuse its old security; with
  the modem login the router reads the telephone line (sync speed, noise margin, attenuation, errors)
  every 10 minutes and can restart the modem (ZTE ZXHN H168N, the modem of WE Egypt).
- **Wi-Fi**: one name for both bands, hide each network on its own, a guest network with its own
  speed and an automatic switch-off, a password per person, a QR code and a printable card for every
  network; phones move to the better band or access point.
- **Access points**: more GAPM-7200 units join by cable or without a cable (mesh), get their address
  by themselves and are updated together.
- **Computers**: switch on, shut down or sleep the computers of the house, now or at set times.
- **USB**: share a USB disk or printer (off until switched on).
- **Settings**: family logins (each sees only their own devices and can ask for more time), updates,
  help report, backup and restore, scheduled restart, back to a new router, language, light or dark.

## Updates

The router checks the releases of this repository once a day and offers an update only when a newer,
**signed** release exists; it refuses anything else. Updates are installed only when you click
**Install now**, and keep your settings.

## Source

- `feed/` — the Virox packages (GPL-2.0-only unless a file says otherwise).
- `device/` — the GAPM-7200 support and the GAPD-7200 image profile for OpenWrt 25.12.6: patches on
  top of the tag `v25.12.6`.
- `build/` — the build settings of the release image (`release.seed`, `product.conf`).

To build the image: [docs/BUILDING.md](docs/BUILDING.md).

## Licence: personal use only, not for sale

Copyright (c) 2026 Ahmed Mahmoud.

Virox is free for **personal and other noncommercial use** (PolyForm Noncommercial 1.0.0). Selling it,
selling routers that carry it, or any other commercial use needs a written licence from the author:
**ahmedmahmoud0131@gmail.com**. The parts that come from other projects (the OpenWrt device patches,
the two looks, the fonts) keep their own licences. Details: [LICENSE.md](LICENSE.md) and
[docs/THIRD-PARTY.md](docs/THIRD-PARTY.md).

## Keywords

LG-7200 firmware, LG7200 OpenWrt, LG 7200 router, Mercury GAPM-7200, GAPM7200, mercury gapm7200
openwrt, Davolink GAPD-7200, GAPD7200 OpenWrt, IPQ4018, MT7621 router firmware, MT7615, Breed recovery,
OpenWrt 25.12, home router parental control, data usage per device, internet package counter, dual WAN,
two internet lines, load balancing, low ping games and calls, ZTE H168N DSL line stats, WE Egypt router.
