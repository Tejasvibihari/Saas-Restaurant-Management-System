import * as userService from './superUsers.service.js'

export async function getUsers(request, response) {
    const result = await userService.listUsers(request.query)
    response.json(result)
}

export async function getUser(request, response) {
    const user = await userService.getUser(request.params.id)
    response.json({ user })
}

export async function updateUserStatus(request, response) {
    const user = await userService.updateUserStatus(
        request.params.id,
        request.body?.status,
    )
    response.json({ message: 'User status updated.', user })
}

export async function updateUserSubscription(request, response) {
    const user = await userService.updateUserSubscription(
        request.params.id,
        request.body ?? {},
    )
    response.json({ message: 'User plan & features updated.', user })
}
