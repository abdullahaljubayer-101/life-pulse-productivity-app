import { createParamDecorator, Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { AppError } from "../common/errors/app-error.ts";
import { IdPipe, notHere } from "../common/request/id.pipe.ts";
import type { Database } from "../ports/database.ts";
import type { OwnGroup } from "../ports/group-repository.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";

type GroupRequest = Request<{ id: string }> & { current?: CurrentSession; group?: OwnGroup };

/** For a route that only the owner of the group may use. All others are for every member. */
export const OnlyOwner = Reflector.createDecorator<void, true>({ transform: () => true });

/** The group in the address: `show(@CurrentGroup() group: OwnGroup)` */
export const CurrentGroup = createParamDecorator((_data: unknown, context: ExecutionContext): OwnGroup => {
  const { group } = context.switchToHttp().getRequest<GroupRequest>();
  if (!group) throw new Error("This route has no GroupRoleGuard");
  return group;
});

/**
 * Lets only members in. For everybody else the group is not there, so nobody learns which ids exist.
 * What changes the members looks again inside its transaction, because somebody can leave in between.
 */
@Injectable()
export class GroupRoleGuard implements CanActivate {
  private readonly id = new IdPipe();

  constructor(
    private readonly reflector: Reflector,
    @Inject(DATABASE) private readonly database: Database,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<GroupRequest>();
    if (!request.current) throw new Error("GroupRoleGuard needs a session");
    const group = await this.database.repositories.groups.findOwn(request.current.user.id, this.id.transform(request.params.id));
    if (!group) throw noGroup();
    if (this.reflector.get(OnlyOwner, context.getHandler()) && group.role !== "owner") throw onlyOwner();
    request.group = group;
    return true;
  }
}

export const noGroup = () => notHere("group");
export const onlyOwner = () => new AppError("not_allowed", "Only the owner of the group can do this.");
