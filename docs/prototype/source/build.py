order=['imgs.js','base.js','core.js','bill.js','menu.js','inv.js','staff.js','rep.js','set.js','common.js','dialogs.js','final.js','flows.js','final2.js','final3.js','final4.js','final5.js','final6.js','final7.js','final8.js','boot.js']
js='\n'.join(open(f).read() for f in order)
css=open('style.css').read()+open('final.css').read()+open('final7.css').read()+open('final8.css').read()
html=f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#FFFFFF">
<title>Restaurant app prototype, clean</title>
<meta name="claude:search" content="A clickable prototype of a restaurant management app in a clean black and sage look. The nine most used screens work: billing with search by dish name or code and quick keys, payment with cash keypad and UPI QR, tables on a floor plan with seats per table and a floor plan editor, a three lane kitchen screen, staff check-in with search and PIN, and phone screens for captain orders, the owner's day, sold out items and expenses. A service style setting switches between table service, counter and token, or both. It has a header search that opens full width, section tabs on bigger screens, live updates like a chat app, bill and payslip design editors, a grouped side menu, and a prototype-only page with every screen and a flow diagram for each feature. for an Indian restaurant, with every designed screen for the computer and the phone. You can sign in with a PIN, take bills with GST, follow kitchen tickets, manage the menu and combos, stock, suppliers, staff attendance and payroll, expenses and reports, settings, printers and day close. It has a sidebar layout, light and dark modes and a choice of theme colours. Similar to a point of sale and back office system.">
<style>
{css}
</style>
</head>
<body>
<div id="root"></div>
<noscript>Please turn on JavaScript to see this preview.</noscript>
<script>

{js}

</script>
</body>
</html>
'''
open('index.html','w').write(html)
print(len(html))
