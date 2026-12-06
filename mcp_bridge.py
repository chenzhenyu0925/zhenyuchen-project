"""Small MCP client runner, kept in the isolated environment with MCP SDK."""

import asyncio
import json
import sys

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def call_blender(payload: dict) -> dict:
    command = payload['command']
    params = StdioServerParameters(command=command[0], args=command[1:])
    async with stdio_client(params) as (read_stream, write_stream):
        async with ClientSession(read_stream, write_stream) as session:
            await session.initialize()
            available = await session.list_tools()
            if not any(tool.name == 'execute_blender_code' for tool in available.tools):
                raise RuntimeError('The Blender MCP server did not expose execute_blender_code.')
            result = await session.call_tool('execute_blender_code', {'code': payload['code']})
            content = [getattr(block, 'text', str(block)) for block in result.content]
            has_error = bool(result.isError)
            for text in content:
                try:
                    if json.loads(text).get('status') == 'error':
                        has_error = True
                except (json.JSONDecodeError, AttributeError):
                    pass
            return {
                'isError': has_error,
                'content': content,
            }


if __name__ == '__main__':
    request = json.load(sys.stdin)
    response = asyncio.run(call_blender(request))
    print(json.dumps(response, ensure_ascii=False))
