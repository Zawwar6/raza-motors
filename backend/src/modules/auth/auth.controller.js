import * as svc from './auth.service.js';
import { ok, created } from '../../utils/http.js';

export const login = async (req, res) => ok(res, await svc.login(req.body));
export const refresh = async (req, res) => ok(res, await svc.refresh(req.body.refreshToken));
export const logout = async (req, res) => { await svc.logout(req.token); ok(res, { loggedOut: true }); };
export const me = async (req, res) => ok(res, { user: req.user });
export const changePassword = async (req, res) => { await svc.changePassword(req.user, req.body); ok(res, { changed: true }); };
export const updateProfile = async (req, res) => ok(res, { user: await svc.updateProfile(req.user, req.body) });
export const createUser = async (req, res) => created(res, await svc.createUser(req.body));
export const listUsers = async (req, res) => ok(res, await svc.listUsers());
export const updateUserWorkspace = async (req, res) =>
  ok(
    res,
    await svc.updateUserWorkspace(
      req.params.id,
      req.body.workspace
    )
  );