/**
 * 사용자 라우터 공용 유틸리티 모듈
 *
 * @date 2026-12-15
 */

var getParam = function(req, name) {
	if (req.body && Object.prototype.hasOwnProperty.call(req.body, name)) {
		return req.body[name];
	}
	if (req.query && Object.prototype.hasOwnProperty.call(req.query, name)) {
		return req.query[name];
	}
	return undefined;
};

var getTrimmedParam = function(req, name) {
	var value = getParam(req, name);
	if (value === undefined || value === null) {
		return '';
	}
	return String(value).trim();
};

var escapeHtml = function(value) {
	return String(value == null ? '' : value).replace(/[&<>"']/g, function(character) {
		return {
			'&': '&amp;',
			'<': '&lt;',
			'>': '&gt;',
			'"': '&quot;',
			"'": '&#39;'
		}[character];
	});
};

var parseOptionalAge = function(rawAge) {
	if (rawAge === undefined || rawAge === null) {
		return { valid: true, value: null };
	}

	var trimmed = String(rawAge).trim();
	if (trimmed === '') {
		return { valid: true, value: null };
	}

	var parsed = Number(trimmed);
	if (!Number.isInteger(parsed) || parsed < 0) {
		return { valid: false, value: null };
	}

	return { valid: true, value: parsed };
};

var sendHtml = function(res, statusCode, body) {
	res.writeHead(statusCode, { 'Content-Type': 'text/html;charset=utf8' });
	res.end(body);
};

var sendDbNotConnected = function(res) {
	sendHtml(
		res,
		503,
		'<h2>데이터베이스 연결 실패</h2>' +
		'<div><p>데이터베이스에 연결하지 못했습니다.</p></div>'
	);
};

var sendErrorHtml = function(res, statusCode, title, message, backHref, backLabel) {
	var html = '<h2>' + escapeHtml(title) + '</h2>' +
		'<p>' + escapeHtml(message) + '</p>';
	if (backHref && backLabel) {
		html += "<br><br><a href='" + escapeHtml(backHref) + "'>" + escapeHtml(backLabel) + '</a>';
	}
	sendHtml(res, statusCode, html);
};

var buildUpdateUrl = function(id, name, age) {
	return '/public/updateuser.html?id=' + encodeURIComponent(id) +
		'&name=' + encodeURIComponent(name == null ? '' : name) +
		'&age=' + encodeURIComponent(age == null ? '' : age);
};

var buildDeleteUrl = function(id) {
	return '/public/deleteuser.html?id=' + encodeURIComponent(id);
};

var renderLoginSuccessHtml = function(id, user) {
	var safeName = user && user.name != null ? user.name : '';
	var safeAge = user ? user.age : null;

	return '<h1>로그인 성공</h1>' +
		'<div><p>사용자 아이디 : ' + escapeHtml(id) + '</p></div>' +
		'<div><p>사용자 이름 : ' + escapeHtml(safeName) + '</p></div>' +
		"<br><br><a href='/public/login.html'>다시 로그인하기</a>" +
		"<br><br><a href='/public/listuser.html'>사용자 리스트</a>" +
		"<br><br><a href='" + escapeHtml(buildUpdateUrl(id, safeName, safeAge)) + "'>사용자 정보 수정</a>" +
		"<br><br><a href='" + escapeHtml(buildDeleteUrl(id)) + "'>사용자 삭제</a>";
};

var renderUserListHtml = function(users) {
	var html = '<h2>사용자 리스트</h2>';

	if (!users || users.length === 0) {
		html += '<p>등록된 사용자가 없습니다.</p>';
	} else {
		html += '<div><ul>';
		for (var i = 0; i < users.length; i++) {
			var user = users[i];
			var updateUrl = buildUpdateUrl(user.id, user.name, user.age);
			html += '<li>#' + (i + 1) + ' : ' +
				escapeHtml(user.id) + ', ' +
				escapeHtml(user.name) + ', ' +
				escapeHtml(user.age) + ' ' +
				"<a href='" + escapeHtml(updateUrl) + "'>[수정]</a> " +
				"<form method='post' action='/process/deleteuser' style='display:inline;margin-left:6px;' " +
				"onsubmit=\"return confirm('정말로 이 사용자를 삭제하시겠습니까?');\">" +
				"<input type='hidden' name='id' value='" + escapeHtml(user.id) + "'>" +
				"<button type='submit'>삭제</button>" +
				'</form>' +
				'</li>';
		}
		html += '</ul></div>';
	}

	html += "<br><br><a href='/public/login.html'>다시 로그인하기</a>";
	html += "<br><br><a href='/public/adduser.html'>사용자 추가</a>";
	html += "<br><br><a href='/public/deleteuser.html'>사용자 삭제</a>";
	return html;
};

module.exports = {
	getParam: getParam,
	getTrimmedParam: getTrimmedParam,
	escapeHtml: escapeHtml,
	parseOptionalAge: parseOptionalAge,
	sendHtml: sendHtml,
	sendDbNotConnected: sendDbNotConnected,
	sendErrorHtml: sendErrorHtml,
	buildUpdateUrl: buildUpdateUrl,
	buildDeleteUrl: buildDeleteUrl,
	renderLoginSuccessHtml: renderLoginSuccessHtml,
	renderUserListHtml: renderUserListHtml
};
