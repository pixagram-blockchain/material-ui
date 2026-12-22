module.exports = {
  recursive: true,
  reporter: 'dot',
  require: [require.resolve('@babel/register'), require.resolve('./test/utils/setup')],
  // React's scheduler keeps a MessageChannel open, which holds current Node versions alive.
  exit: true,
};
