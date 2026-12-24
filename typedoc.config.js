/** Builds the site of the documentation: the guide, and the code that the three apps share. */
export default {
  name: 'Escale Web template',
  entryPoints: ['shared/src/*.ts', 'shared/src/*.tsx', 'shared/src/chat/*'],
  tsconfig: 'tsconfig.json',
  readme: 'none',
  projectDocuments: ['docs/*.md'],
  out: 'site',
  validation: { notExported: false, invalidLink: true, invalidPath: true, notDocumented: false },
  treatWarningsAsErrors: true,
};
