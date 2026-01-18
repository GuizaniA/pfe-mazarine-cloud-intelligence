import { Router } from "express";
import {authLocal} from '../middlewares/authLocal.js'
import { initiateSSO,authSSO } from "../middlewares/authSSO.js";
import { loginLocal,loginSSO,changePassword,resetPassword,confirmReset,logout,refreshToken } from "../controllers/auth.Controller.js";
import { verifyAuth } from "../middlewares/verifyAuth.js";


const router= Router()



// Local AUTH Routes

router.post('/login',authLocal,loginLocal)

router.post('/change-password',verifyAuth,changePassword)

router.post('/reset-password',resetPassword)

router.post('/confirm-reset',confirmReset)

//SSO AUTH (JumpCloud)

router.get('/sso',initiateSSO)

router.post('/sso/callback',authSSO,loginSSO)

//Refresh Token
router.post('/refresh', refreshToken)   


//logout
router.post('/logout', verifyAuth, logout)  


export default router





