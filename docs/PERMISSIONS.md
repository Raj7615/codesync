# Permissions

CodeSync asks for the minimum Chrome permissions it needs.

## Always requested at install

| Permission | Why |
|---|---|
| `storage` | Saves your settings, activity history and the pending-upload queue locally. |
| `notifications` | Shows upload success / failure notifications (can be turned off). |
| `alarms` | Schedules retries of failed uploads (Phase 5). |
| `scripting` | Registers the content script only for platforms you enable. |
| `activeTab` | Lets the popup see the URL of the tab you opened it on, to show the current platform. Granted only when you click the toolbar icon. |
| `https://api.github.com/*`, `https://github.com/*` | GitHub sign-in (device flow) and uploading files through the GitHub REST API. |

## Requested only when you enable a platform

Chrome shows a prompt per site. Disabling a platform in the popup removes that access again.

| Platform | Access |
|---|---|
| LeetCode | `https://leetcode.com/*` |
| CodeChef | `https://*.codechef.com/*` |
| GeeksforGeeks | `https://*.geeksforgeeks.org/*` |
| Codeforces | `https://codeforces.com/*` |

## What CodeSync does not do

- No analytics or telemetry; no servers other than GitHub receive your code.
- No access to sites you have not enabled, no `tabs`, `cookies` or `webRequest` permission.
- Your GitHub token is never given to web pages, content scripts or the popup.
