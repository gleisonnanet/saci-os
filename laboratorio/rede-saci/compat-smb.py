"""Fix two response-format interoperability issues in the local Impacket test fixture.
Not distributed in the Tribo ISO. The production SMB client remains rclone.
"""
from pathlib import Path
p=Path(__file__).parent/'python/impacket/smbserver.py'
s=p.read_text()
needle="                        respPacket['SessionID'] = connData['Uid']"
if needle in s:
    s=s.replace(needle,"                        respPacket['SessionID'] = packet['SessionID'] if packet['Command'] == smb2.SMB2_LOGOFF else connData['Uid']",1)
a=s.index('    def smb2Create(')
b=s.index('    def smb2Close(',a)
s=s[:a]+s[a:b].replace('errorCode = STATUS_NO_SUCH_FILE','errorCode = STATUS_OBJECT_NAME_NOT_FOUND')+s[b:]
p.write_text(s)
