"""Run after npm run sync in the target checkout."""
from pathlib import Path
import json,os,plistlib,struct,xml.etree.ElementTree as ET
www=Path(os.environ.get('FOLIO_WWW',Path(__file__).resolve().parents[2]/'www')).resolve()
base=www.parent
config=json.loads((base/'capacitor.config.json').read_text())
assert config['appId']=='app.folio.scanner'
assert config['android']['allowMixedContent']==False
assert config['loggingBehavior']=='none'
andbase=base/'android/app/src/main'
ios=base/'ios/App/App'
ns='{http://schemas.android.com/apk/res/android}'
doc=ET.parse(andbase/'AndroidManifest.xml').getroot()
app=doc.find('application')
assert app.get(ns+'allowBackup')==app.get(ns+'usesCleartextTraffic')=='false'
assert app.find('provider').get(ns+'exported')=='false'
assert {x.get(ns+'name') for x in doc.findall('uses-permission')}=={'android.permission.'+s for s in ('CAMERA','INTERNET')}
info=plistlib.loads((ios/'Info.plist').read_bytes())
privacy=plistlib.loads((ios/'PrivacyInfo.xcprivacy').read_bytes())
assert info['NSCameraUsageDescription'] and info['NSPhotoLibraryUsageDescription']
assert not privacy['NSPrivacyTracking']
icon=ios/'Assets.xcassets/AppIcon.appiconset'
raw=(icon/json.loads((icon/'Contents.json').read_text())['images'][0]['filename']).read_bytes()
assert struct.unpack('>II',raw[16:24])==(1024,1024) and raw[25]==2
assert config['appId'] in (base/'android/app/build.gradle').read_text() and config['appId'] in (base/'ios/App/App.xcodeproj/project.pbxproj').read_text()
print("App ID, source manifest flags, iOS permission descriptions, tracking flag and icon metadata passed")
for name,folder in [('Android',andbase/'assets/public'),('iOS',ios/'public')]:
 paths=lambda p:{x.relative_to(p) for x in p.rglob('*') if x.is_file()}
 expected=paths(www)
 actual=paths(folder)
 assert expected and actual-expected<={Path('cordova.js'),Path('cordova_plugins.js')}
 assert all((www/path).read_bytes()==(folder/path).read_bytes() for path in expected)
 print(name,len(expected),'matching web files, extra files',sorted(map(str,actual-expected)))
