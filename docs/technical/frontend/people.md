---
covers: [src/people.ts, src/gait.ts, art/person.py, test/gait.test.ts]
---
# People

`Crowd` holds everyone on one island and draws them as a single instanced mesh. Each person's pose is sent as a few numbers and applied in the vertex shader.

**Input limit.** Graphics cards accept 16 inputs per vertex and the figure is close to that. Going over makes everyone vanish, so pack new values into the existing ones.

## Walking

`src/gait.ts` places the foot first: heel down, flat, then up on the ball. It solves the hip and knee from that. `table()` stores the poses for a full stride at 16 speeds, and the shader reads them as a texture. The stride advances by the ground actually covered.

`test/gait.test.ts` checks that planted feet stay still and that the walk stays within 11 degrees of published joint angles.

`Crowd.stroll()` moves people along a path. They keep to one side, go round slower people, and some walk beside a friend.

## Being hit

1. `knock()` turns the person into a physics body. Anyone within 18 m runs.
2. `lie()` draws them while they tumble and rest, for about 2.5 to 5.5 seconds.
3. `rise()` brings them to their feet. It waits while the car is within 3 m.
4. `flag()` shows the mark overhead and fades it.

Children, the autopilot and speeds under 3 m/s never cause a hit.
