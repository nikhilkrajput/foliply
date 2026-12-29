# Foliply 0.1.1

Write in thin, named sheets of ink over any PDF or notebook page. Rewind the ink, hide parts to test yourself, mark the margins. Open it: https://nikhilkrajput.github.io/foliply/

Works on iPad, Android, iPhone and touch laptops. Offline, no account, nothing leaves the device.

- Run on this computer: `python serve.py`, then open http://localhost:8833
- Try from a phone or tablet on the same Wi-Fi: `python serve.py --lan`, then open http://<this computer's address>:8833. Installing to the home screen and offline use need an HTTPS address.
- Tests: `node tests/pure.test.js`, and open http://localhost:8833/tests/run.html (uses its own database)
- Before publishing: `python make_sw.py` (writes the offline file list and version)
- Fonts are under the SIL Open Font License, pdf.js under Apache 2.0.
