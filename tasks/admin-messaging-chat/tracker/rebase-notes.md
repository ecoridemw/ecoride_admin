# Stack rebase notes (lower layers merged with rewritten branches)
- C2 (feature/251126livechathub) was branched from C1 at f338267. C1 merged as e81ae44. Rebase with: `git rebase --onto origin/main f338267`
- C5 (feature/251126livechatshell) was branched from C4 at 6680cbd. C4 merged as be73ac4. Rebase with: `git rebase --onto origin/main 6680cbd`
- C6 (feature/251126livechatthread) was branched from C5 at 26690d7. C5 merged as e75fa04. Rebase with: `git rebase --onto origin/main 26690d7`
- M3 (feature/251126messagedraftstab) was branched from D1 at cd1bb08. If D1 changes or merges, rebase with: `git rebase --onto <new D1 tip or origin/main> cd1bb08`
- C3 (feature/251126livechatpush) was branched from C2 at bce80af.
- C7 (feature/251126livechatbrowserpush) was branched from C6 at 9d01f81. Also needs C3 (#324) for the client push path.
