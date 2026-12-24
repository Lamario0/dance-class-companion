# Vagaro helper

Chrome extension for one admin's own computer. When you open a class's **Check In** list on Vagaro's calendar, it compares that list with the class's check-ins in Dance Class Companion and can mark the students the front desk missed. It never presses Apply, No-Show or Check-In All.

**Install:** `chrome://extensions` > Developer mode > Load unpacked > this folder.

**Use:** open Admin > Attendance on danceclasscompanion.com (it only checks today's classes; "Ready in the Vagaro helper"), then on Vagaro click the class > Check In. The class is matched by day and start time: the label in Admin > Class slots needs both ("Tues 7:00pm", "Tues 7-9:00pm"). Review, press **Mark**, then press **Apply** in Vagaro.

**Data:** names and ids (no emails) stay in this browser's extension storage; a day is dropped when the next one is saved, name matches are kept.

**Not verified on live Vagaro:** how a selected toggle looks (the helper says so if it can't confirm a mark), and whether students already checked in stay in the window.

**Terms:** Vagaro's agreement bars software that interacts with its service without its written consent. The studio owner should know before this is used on live classes.

Test: `npx tsx --test tests/vagaro-helper.test.ts`; panel: `npm run dev`, then `/vagaro-helper/test/mock.html`.
