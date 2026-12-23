# 오늘의 코디 이용약관·개인정보 처리방침

GitHub Pages로 공개하는 정적 페이지예요.

- 이용약관: https://kammy0328.github.io/todays-codi-legal/terms.html
- 개인정보 처리방침: https://kammy0328.github.io/todays-codi-legal/privacy.html

원본은 kammy0328/todays-codi 저장소의 docs/legal 폴더예요. 고칠 때 둘을 같이 고쳐 주세요.

## AI 연결 화면 (connect.html)

Claude·ChatGPT에 옷장을 연결할 때 로그인하고 허용하는 화면이에요. 원본이 이 저장소에 있어요. 켜는 순서는 todays-codi의 supabase/README.md "외부 AI 연결(MCP) 켜기"에 있어요.

- 파일: `connect.html`, `connect.css`, `connect.js`, `img/`, `fonts/`. 외부 스크립트는 쓰지 않아요.
- 연결을 허용하는 곳은 `connect.js`의 `AI_BY_HOST`에 있어요(claude.ai, claude.com, chatgpt.com).
- 화면 글자를 고치면 `tools/subset-fonts.sh`로 글꼴을 다시 만들어 주세요.
