@echo off
rem SPDX-FileCopyrightText: 2026 wubingshuazi
rem SPDX-License-Identifier: AGPL-3.0-only
rem Copyright (C) 2026 wubingshuazi | https://github.com/wubingshuazi/agent-hub-utils
rem See NOTICE.md for GNU AGPLv3 section 7 terms. No warranty.
setlocal
echo Agent Hub Utils  v0.1.1   ^|   https://github.com/wubingshuazi/agent-hub-utils
echo AGPL-3.0-only   ^|   See LICENSE and NOTICE.md   ^|   No warranty
pushd "%~dp0" || exit /b 1
node demo.mjs
set "result=%errorlevel%"
popd
if not defined DEMO_NO_PAUSE pause
exit /b %result%
