export type Http = (url: string, init?: RequestInit) => Promise<Response>;
export type Run = { repository: string; token: string; sha: string };

export function github({ repository, token }: Run, http: Http) {
  return {
    async json(path: string) {
      const url = `https://api.github.com/repos/${repository}/${path}`;
      const response = await http(url, {
        headers: { authorization: `Bearer ${token}` },
      });
      if (!response.ok)
        throw new Error(`GitHub returned ${response.status} for ${url}`);
      return response.json();
    },
  };
}
