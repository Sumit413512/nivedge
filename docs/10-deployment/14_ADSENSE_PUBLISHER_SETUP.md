# AdSense publisher setup

The public inventory starts with the three original guides under `/learn`. The initial release uses `ads.txt` for ownership verification and loads no advertising JavaScript.

1. Set `NIVEDGE_PUBLISHER_HOST` to the canonical public hostname accepted by AdSense. Use the host alone. Leave the variable empty on development and preview deployments.
2. Set `NIVEDGE_ADSENSE_PUBLISHER_ID` to the exact `pub-` ID from the NIVEDGE AdSense account, followed by 16 digits. Deploy both settings to the public site and confirm that `/ads.txt` returns the matching Google record.
3. In AdSense Sites, add the canonical domain, select the ads.txt verification method and request review. The canonical host allows Google to crawl the learning pages. The rest of the product retains its existing page-level indexing rules.
4. Wait for the site to show Ready. Before serving ads, publish the applicable privacy disclosures, configure the required consent in AdSense Privacy & messaging, and verify the chosen placement on the guides. Use manual placements on the article pages and leave Auto ads off. Verify that the signed-in and trading routes make no ad requests.

Clearing `NIVEDGE_PUBLISHER_HOST` and redeploying restores the default crawler restrictions and disables the ads.txt record.

[Connect a site to AdSense](https://support.google.com/adsense/answer/7584263) · [Check site status](https://support.google.com/adsense/answer/12170222) · [Google consent requirements](https://support.google.com/adsense/answer/13554116)
