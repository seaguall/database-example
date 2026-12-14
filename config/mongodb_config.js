
/**
 * 설정 파일
 *
 * @date 2026-12-14
 * @author seaguall
 */

module.exports = {
	server_port: 3000,
	db_url: 'mongodb://localhost:27017/local',
	db_schemas: [
	    {file:'../database/mongodb_user_schema', collection:'users', schemaName:'UserSchema', modelName:'UserModel'}
	],
	route_info: [
	    //===== User =====//
	    {file:'../routes/mongodb_user', path:'/process/login', method:'login', type:'post'}					// user.login 
	    ,{file:'../routes/mongodb_user', path:'/process/adduser', method:'adduser', type:'post'}			// user.adduser 
	    ,{file:'../routes/mongodb_user', path:'/process/listuser', method:'listuser', type:'post'}			// user.listuser 
	    ,{file:'../routes/mongodb_user', path:'/process/updateuser', method:'updateuser', type:'post'}		// user.updateuser 
	    ,{file:'../routes/mongodb_user', path:'/process/deleteuser', method:'deleteuser', type:'post'}		// user.deleteuser 
	]
}