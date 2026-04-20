import asyncio, sys
sys.path.append('/app')

async def check_labels_endpoint():
    from app.services.plane_client import plane_client
    labels = await plane_client._fetch_all_pages('labels')
    print(f"Total labels: {len(labels)}")
    for l in labels:
        print(f"  ID: {l.get('id')}, Name: {l.get('name')}, Color: {l.get('color')}")

    # Also check label_detail on issues with expand=labels
    print("\n--- Checking issue with label_detail ---")
    issues = await plane_client._fetch_all_pages('issues')
    for i in issues[:3]:
        name = i.get("name", "")[:40]
        ld = i.get("label_detail", [])
        print(f"Issue: {name}")
        print(f"  label_detail: {ld}")

asyncio.run(check_labels_endpoint())
