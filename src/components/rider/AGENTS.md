# Rider city
- Riders change city only through request_rider_city_change (zero cash due, no active delivery) and staff decide_rider_city_change; a trigger blocks direct self-edits of riders.city_id to protect COD recovery.
- Food pickup is explicit physical-handover confirmation after recorded shop arrival, through rider_delivery_action; estimates never auto-pick up and grocery readiness remains independent.
