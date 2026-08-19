import { useEffect, useMemo, useRef } from 'react'
import { Animated, Dimensions, StyleSheet, View } from 'react-native'

const palette = ['#3B7F5A', '#D8F169', '#F0A85A', '#6476A8', '#D96961', '#8FCF77']

export function Confetti() {
  const progress = useRef(new Animated.Value(0)).current
  const pieces = useMemo(() => Array.from({ length: 28 }, (_, index) => ({
    left: ((index * 37) % 100) / 100,
    delay: (index % 7) * 60,
    color: palette[index % palette.length],
    rotate: (index % 2 ? 1 : -1) * (120 + index * 11),
  })), [])
  const height = Dimensions.get('window').height

  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 1_850, useNativeDriver: true }).start()
  }, [progress])

  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {pieces.map((piece, index) => {
      const start = piece.delay / 2_300
      return <Animated.View key={index} style={[styles.piece, {
        left: `${piece.left * 100}%`,
        backgroundColor: piece.color,
        opacity: progress.interpolate({ inputRange: [0, start, Math.min(.98, start + .12), 1], outputRange: [0, 0, 1, 0] }),
        transform: [
          { translateY: progress.interpolate({ inputRange: [0, start, 1], outputRange: [-25, -25, height * .72] }) },
          { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${piece.rotate}deg`] }) },
        ],
      }]} />
    })}
  </View>
}

const styles = StyleSheet.create({
  piece: { position: 'absolute', top: 0, width: 8, height: 13, borderRadius: 2 },
})
