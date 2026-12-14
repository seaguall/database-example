/**
 * 사용자 정보 처리 모듈 (PostgreSQL)
 * 데이터베이스 관련 객체들을 req.app.get('database')로 참조
 *
 * @date 2026-12-14
 * @author seaguall
 */

var crypto = require('crypto');
var utils = require('./user_route_utils');

var usersTableClient = null;
var usersTableReady = null;

var queryDatabase = function(database, sql, params) {
	return new Promise(function(resolve, reject) {
		var callback = function(err, result) {
			if (err) {
				reject(err);
				return;
			}
			resolve(result);
		};

		if (typeof params === 'undefined') {
			database.db.query(sql, callback);
		} else {
			database.db.query(sql, params, callback);
		}
	});
};

var hashPassword = function(password, salt) {
	return crypto.createHmac('sha1', salt).update(password, 'utf8').digest('hex');
};

var ensureUsersTable = function(database) {
	if (usersTableClient === database.db && usersTableReady) {
		return usersTableReady;
	}

	usersTableClient = database.db;
	usersTableReady = (async function() {
		await queryDatabase(database, `CREATE TABLE IF NOT EXISTS public.users (
			id VARCHAR(255) PRIMARY KEY,
			name VARCHAR(255),
			age INTEGER,
			salt VARCHAR(64) NOT NULL,
			hashed_password CHAR(40) NOT NULL
		)`);
		await queryDatabase(database, 'ALTER TABLE public.users ADD COLUMN IF NOT EXISTS salt VARCHAR(64)');
		await queryDatabase(database, 'ALTER TABLE public.users ADD COLUMN IF NOT EXISTS hashed_password CHAR(40)');

		var legacyPasswordColumn = await queryDatabase(
			database,
			`SELECT EXISTS (
				SELECT 1 FROM information_schema.columns
				WHERE table_schema = 'public'
				  AND table_name = 'users'
				  AND column_name = 'password'
			) AS exists`
		);

		if (legacyPasswordColumn.rows[0].exists) {
			var legacyUsers = await queryDatabase(
				database,
				'SELECT id, password, salt, hashed_password FROM public.users'
			);

			for (var i = 0; i < legacyUsers.rows.length; i++) {
				var legacyUser = legacyUsers.rows[i];
				if (legacyUser.salt && legacyUser.hashed_password) {
					continue;
				}
				if (legacyUser.password == null) {
					throw new Error('기존 사용자의 비밀번호를 해시로 이전할 수 없습니다: ' + legacyUser.id);
				}

				var salt = crypto.randomBytes(16).toString('hex');
				var hashedPassword = hashPassword(String(legacyUser.password), salt);
				await queryDatabase(
					database,
					'UPDATE public.users SET salt = $1, hashed_password = $2 WHERE id = $3',
					[salt, hashedPassword, legacyUser.id]
				);
			}

			await queryDatabase(database, 'ALTER TABLE public.users ALTER COLUMN salt SET NOT NULL');
			await queryDatabase(database, 'ALTER TABLE public.users ALTER COLUMN hashed_password SET NOT NULL');
			await queryDatabase(database, 'ALTER TABLE public.users DROP COLUMN password');
		} else {
			var incompleteUsers = await queryDatabase(
				database,
				'SELECT COUNT(*) AS count FROM public.users WHERE salt IS NULL OR hashed_password IS NULL'
			);
			if (Number(incompleteUsers.rows[0].count) > 0) {
				throw new Error('비밀번호 salt 또는 해시가 없는 사용자 데이터가 있습니다.');
			}
		}
	})().catch(function(err) {
		usersTableClient = null;
		usersTableReady = null;
		throw err;
	});

	return usersTableReady;
};

var login = function(req, res) {
	console.log('user(postgresql_user.js) 모듈 안에 있는 login 호출됨.');

	var paramId = utils.getTrimmedParam(req, 'id');
	var paramPassword = utils.getParam(req, 'password');

	if (!paramId || typeof paramPassword !== 'string' || paramPassword.length === 0) {
		utils.sendErrorHtml(
			res,
			400,
			'입력 오류',
			'아이디와 비밀번호를 모두 입력해 주세요.',
			'/public/login.html',
			'다시 로그인하기'
		);
		return;
	}

	var database = req.app.get('database');
	if (!database || !database.db) {
		utils.sendDbNotConnected(res);
		return;
	}

	ensureUsersTable(database)
		.then(function() {
			return queryDatabase(
				database,
				'SELECT id, name, age, salt, hashed_password FROM public.users WHERE id = $1',
				[paramId]
			);
		})
		.then(function(result) {
			var user = result.rows[0];
			var suppliedHash = user && user.salt
				? hashPassword(String(paramPassword || ''), user.salt)
				: '';
			var storedHash = user && user.hashed_password;
			var isAuthenticated = typeof storedHash === 'string' &&
				/^[a-f0-9]{40}$/i.test(storedHash) &&
				/^[a-f0-9]{40}$/i.test(suppliedHash) &&
				crypto.timingSafeEqual(
					Buffer.from(suppliedHash, 'hex'),
					Buffer.from(storedHash, 'hex')
				);

			if (isAuthenticated) {
				utils.sendHtml(res, 200, utils.renderLoginSuccessHtml(paramId, user));
			} else {
				utils.sendHtml(
					res,
					200,
					'<h1>로그인 실패</h1>' +
					'<div><p>아이디와 패스워드를 다시 확인하십시오.</p></div>' +
					"<br><br><a href='/public/login.html'>다시 로그인하기</a>"
				);
			}
		})
		.catch(function(err) {
			console.error('사용자 로그인 중 에러 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 로그인 중 에러 발생', err.message, '/public/login.html', '다시 로그인하기');
		});
};

var adduser = function(req, res) {
	console.log('user(postgresql_user.js) 모듈 안에 있는 adduser 호출됨.');

	var paramId = utils.getTrimmedParam(req, 'id');
	var paramPassword = utils.getParam(req, 'password');
	var rawName = utils.getParam(req, 'name');
	var paramName = rawName == null || String(rawName).trim() === '' ? null : String(rawName).trim();
	var ageResult = utils.parseOptionalAge(utils.getParam(req, 'age'));

	if (!paramId || typeof paramPassword !== 'string' || paramPassword.length === 0) {
		utils.sendErrorHtml(
			res,
			400,
			'입력 오류',
			'아이디와 비밀번호는 필수 입력 항목입니다.',
			'/public/adduser.html',
			'사용자 추가 화면으로 돌아가기'
		);
		return;
	}

	if (!ageResult.valid) {
		utils.sendErrorHtml(
			res,
			400,
			'입력 오류',
			'나이는 0 이상의 정수여야 합니다.',
			'/public/adduser.html',
			'사용자 추가 화면으로 돌아가기'
		);
		return;
	}

	console.log('사용자 추가 요청 아이디 : ' + paramId);

	var database = req.app.get('database');
	if (!database || !database.db) {
		utils.sendDbNotConnected(res);
		return;
	}

	addUser(database, paramId, paramPassword, paramName, ageResult.value, function(err, addedUser) {
		if (err) {
			console.error('사용자 추가 중 에러 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 추가 중 에러 발생', err.message, '/public/adduser.html', '사용자 추가 화면으로 돌아가기');
			return;
		}

		if (addedUser) {
			utils.sendHtml(
				res,
				200,
				'<h2>사용자 추가 성공</h2>' +
				'<div><p>사용자 아이디 : ' + utils.escapeHtml(paramId) + '</p></div>' +
				'<div><p>사용자 이름 : ' + utils.escapeHtml(paramName) + '</p></div>' +
				'<div><p>사용자 나이 : ' + utils.escapeHtml(ageResult.value) + '</p></div>' +
				"<br><br><a href='/public/login.html'>다시 로그인하기</a>" +
				"<br><br><a href='/public/listuser.html'>사용자 리스트</a>"
			);
		} else {
			utils.sendHtml(res, 503, '<h2>사용자 추가 실패</h2>');
		}
	});
};

var listuser = function(req, res) {
	console.log('user(postgresql_user.js) 모듈 안에 있는 listuser 호출됨.');

	var database = req.app.get('database');
	if (!database || !database.db) {
		utils.sendDbNotConnected(res);
		return;
	}

	ensureUsersTable(database)
		.then(function() {
			return queryDatabase(database, 'SELECT id, name, age FROM public.users ORDER BY id');
		})
		.then(function(result) {
			utils.sendHtml(res, 200, utils.renderUserListHtml(result.rows));
		})
		.catch(function(err) {
			console.error('사용자 리스트 조회 중 에러 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 리스트 조회 중 에러 발생', err.message);
		});
};

// 사용자 정보 업데이트 하는 함수
var updateuser = function(req, res) {
	console.log('/process/updateuser 호출됨.');

	var paramId = utils.getTrimmedParam(req, 'id');
	var rawName = utils.getParam(req, 'name');
	var paramName = rawName == null || String(rawName).trim() === '' ? null : String(rawName).trim();
	var ageResult = utils.parseOptionalAge(utils.getParam(req, 'age'));

	if (!paramId) {
		utils.sendErrorHtml(
			res,
			400,
			'입력 오류',
			'수정할 사용자 아이디를 입력해 주세요.',
			'/public/listuser.html',
			'사용자 리스트'
		);
		return;
	}

	if (!ageResult.valid) {
		utils.sendErrorHtml(
			res,
			400,
			'입력 오류',
			'나이는 0 이상의 정수여야 합니다.',
			utils.buildUpdateUrl(paramId, paramName, ''),
			'수정 화면으로 돌아가기'
		);
		return;
	}

	var database = req.app.get('database');
	console.log('사용자 수정 요청 아이디 : ' + paramId);

	if (!database || !database.db) {
		utils.sendDbNotConnected(res);
		return;
	}

	updateUser(database, paramId, paramName, ageResult.value, function(err, result) {
		if (err) {
			console.error('사용자 수정 중 오류 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 수정 중 오류 발생', err.message);
			return;
		}

		if (result && result.rowCount > 0) {
			utils.sendHtml(
				res,
				200,
				'<h2>사용자 수정 성공</h2>' +
				"<br><br><a href='/public/login.html'>로그인하기</a>" +
				"<br><br><a href='/public/listuser.html'>사용자 리스트</a>"
			);
		} else {
			utils.sendHtml(
				res,
				404,
				'<h2>수정할 사용자를 찾을 수 없습니다.</h2>' +
				"<br><br><a href='/public/listuser.html'>사용자 리스트</a>"
			);
		}
	});
};

// 사용자 삭제하는 함수
var deleteuser = function(req, res) {
	console.log('/process/deleteuser (postgresql_user.js) 호출됨.');

	var paramId = utils.getTrimmedParam(req, 'id');
	if (!paramId) {
		utils.sendErrorHtml(
			res,
			400,
			'입력 오류',
			'삭제할 사용자 아이디를 입력해 주세요.',
			'/public/deleteuser.html',
			'사용자 삭제 화면으로 돌아가기'
		);
		return;
	}

	var database = req.app.get('database');
	console.log('사용자 삭제 요청 아이디 : ' + paramId);

	if (!database || !database.db) {
		utils.sendDbNotConnected(res);
		return;
	}

	deleteUser(database, paramId, function(err, result) {
		if (err) {
			console.error('사용자 삭제 중 오류 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 삭제 중 오류 발생', err.message, '/public/deleteuser.html', '사용자 삭제 화면으로 돌아가기');
			return;
		}

		if (result && result.rowCount > 0) {
			utils.sendHtml(
				res,
				200,
				'<h2>사용자 삭제 성공</h2>' +
				'<div><p>삭제된 사용자 아이디 : ' + utils.escapeHtml(paramId) + '</p></div>' +
				"<br><br><a href='/public/listuser.html'>사용자 리스트</a>" +
				"<br><br><a href='/public/adduser.html'>사용자 추가</a>" +
				"<br><br><a href='/public/login.html'>로그인하기</a>"
			);
		} else {
			utils.sendHtml(
				res,
				404,
				'<h2>삭제할 사용자를 찾을 수 없습니다.</h2>' +
				"<br><br><a href='/public/listuser.html'>사용자 리스트</a>" +
				"<br><br><a href='/public/deleteuser.html'>다시 시도하기</a>"
			);
		}
	});
};

// 사용자를 등록하는 함수
var addUser = function(database, id, password, name, age, callback) {
	console.log('addUser 호출됨 : ' + id + ', ' + name + ', ' + age);

	var salt = crypto.randomBytes(16).toString('hex');
	var hashedPassword = hashPassword(String(password), salt);

	ensureUsersTable(database)
		.then(function() {
			return queryDatabase(
				database,
				'INSERT INTO public.users (id, name, age, salt, hashed_password) VALUES ($1, $2, $3, $4, $5) RETURNING id',
				[id, name, age, salt, hashedPassword]
			);
		})
		.then(
			function(result) {
				callback(null, result);
			},
			function(err) {
				callback(err, null);
			}
		);
};

// 사용자 정보를 수정하는 함수
var updateUser = function(database, id, name, age, callback) {
	console.log('updateUser 호출됨 : ' + id);

	ensureUsersTable(database)
		.then(function() {
			return queryDatabase(
				database,
				'UPDATE public.users SET name = $1, age = $2 WHERE id = $3 RETURNING id',
				[name, age, id]
			);
		})
		.then(
			function(result) {
				callback(null, result);
			},
			function(err) {
				callback(err, null);
			}
		);
};

// 사용자를 삭제하는 함수
var deleteUser = function(database, id, callback) {
	console.log('deleteUser 호출됨 : ' + id);

	ensureUsersTable(database)
		.then(function() {
			return queryDatabase(
				database,
				'DELETE FROM public.users WHERE id = $1 RETURNING id',
				[id]
			);
		})
		.then(
			function(result) {
				callback(null, result);
			},
			function(err) {
				callback(err, null);
			}
		);
};

module.exports.login = login;
module.exports.adduser = adduser;
module.exports.listuser = listuser;
module.exports.updateuser = updateuser;
module.exports.deleteuser = deleteuser;
