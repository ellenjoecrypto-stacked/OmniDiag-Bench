# OmniDiag competitive toolkit · capability and release matrix
December 24, 2026. The benchmark is Wondershare's [public Full Toolkit feature listing](https://drfone.wondershare.com/drfone-toolkit.html). This is an independent implementation, not a clone, licensed integration, or feature-parity claim.

| Family | Implemented | Next validation |
| --- | --- | --- |
| System repair | Authorized single USB Android restart; scoped Settings launch for storage, apps, Wi-Fi, Bluetooth, display, sound, battery; supported iPhone update/recovery route | Android Windows USB on two shop-owned models, verify actual screen/startup; native iOS adapter not yet built |
| Health | Android manufacturer/model/OS/security patch/boot indicator, reported battery and aggregate storage, with explicit unavailable fields and safety flags | Compare against actual phone settings and manufacturer diagnostics |
| File manager | Owner-selected local file comparison and copy-with-readback; USB MTP/Apple Devices handoff | Native OS file picker, compare correct and deliberately altered copies; cannot browse locked contents |
| Backup/restore | Official tools; independently verify selected accessible exported files | Restore on separate shop-owned target; do not validate backup with a hash alone |
| Device migration | Official setup transfer links | Verify source/target account, supported OS and resulting selected data |
| Chat migration | Official WhatsApp steps; preserve missing-chat backups | Owner verifies actual restore in official app |
| Recovery | Preserve existing data and backup, supported recovery/handoff | No deleted-data extraction implementation |
| Mirroring | Optional separately installed scrcpy display-only launcher; explicit owner consent | Verify window on actual authorized Android phone, timeout and exit |
| Erase | Manufacturer route; separate informed approval | No automated erase; approved shop-owned test device only |
| Access | Provider/carrier/owner/organization recovery | No lock bypass engine |
| Password manager | Built-in owner-operated manager | No credential capture or export |
| Virtual location/root | Not included in repair mode | Separate authorized development environment only |

## Better-than-benchmark acceptance criteria (targets, not measured superiority)
- One connected, authorized US​B device; expired, mismatched, network-only and unauthorized transports never execute a device action.
- Every operation displays actual observed, requested, unavailable or incomplete status, never a fabricated success.
- Locally parsed allowlisted health fields, not device dumps, serials, or customer data.
- Data preservation, no automatic destructive repair, explicit owner consent; supported recovery only.
- File copy verification checks size and SHA-256 readback; no cloud upload and no file contents in learning.
- Current compatibility matrix, dependency setup, clean installation and actual functional retest on each supported phone model before marketing it as a native repair capability.

## Technical sources
- Android [ADB](https://developer.android.com/tools/adb), [dumpsys](https://developer.android.com/tools/dumpsys), [Settings intents](https://developer.android.com/reference/android/provider/Settings).
- [Android USB file transfer](https://support.google.com/android/answer/9064445), [backup/restore](https://support.google.com/android/answer/2819582), [device migration](https://support.google.com/android/answer/6193424).
- [Apple Devices software update](https://support.apple.com/guide/devices-windows/update-the-software-on-your-apple-device-mchl0e5e3d56/windows), [backup/restore](https://support.apple.com/en-au/guide/devices-windows/mchla3c8ed03/windows), [Move to iOS](https://support.apple.com/en-us/118670).
- [WhatsApp chat transfer](https://faq.whatsapp.com/209942271778103/), [scrcpy upstream](https://github.com/Genymobile/scrcpy).
